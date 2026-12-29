import { originals, stemFile } from './stems.ts'
import { prepareVP9 } from './vp9.ts'
// Remembers in this browser what was done to which files, but not the files themselves.
import { ask, chooseFiles, reopen, sampleOf, type Chosen } from './files.ts'
import { encodeProject, parseProject, retryMissing, validCopy } from './project.ts'
import { activeSounds, type View } from 'seamcut/editor'
import type { Picture as Inset } from './mix.ts'
import { validate } from 'seamcut-compose'
import type { Layer } from './background.ts'
import { derive } from './derive.ts'
import type { Step } from './retime.ts'
import type { Edit } from 'seamcut-timeline'
import type { AllWords } from './words.ts'

export interface KeptFile {
  readonly name: string
  readonly size: number
  readonly lastModified?: number
  readonly sample?: string
  /** Opens the file again without choosing it, where the browser can do that. */
  readonly handle?: FileSystemFileHandle | undefined
}

export interface Kept {
  readonly marks?: number[]
  readonly files: readonly (KeptFile & { readonly steps?: readonly Step[] })[]
  readonly edit: Edit
  readonly view?: View
  /** Missing in what was kept before there were words. */
  readonly words?: AllWords
  readonly insets?: readonly (KeptFile & (Omit<Inset, 'file'> & {blend?:string;shape?:string;ease?:string}))[]
  readonly background?: readonly (KeptFile & Omit<Layer, 'file'> & {stem?:import('./dual.ts').Stem})[]
}

const NAME = 'seamcut'
const KEY = 'last'

const answerOf = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function withStore<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const opening = indexedDB.open(NAME)
  opening.onupgradeneeded = () => opening.result.createObjectStore(NAME)
  const database = await answerOf(opening)
  try {
    const transaction = database.transaction(NAME, mode)
    const request = use(transaction.objectStore(NAME))
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error ?? new Error('Autosave aborted'))
    })
    const [result] = await Promise.all([request, committed])
    return result
  } finally {
    database.close()
  }
}

const PREVIOUS = 'previous'
const RECOVERY = 'seamcut:unfinished'
type LocalCopy = Kept & { readonly savedAt?: number }
let pending: LocalCopy | undefined
let interrupted: LocalCopy | undefined
let newest = 0

function stamp(copy?: LocalCopy): number {
  const at = copy?.savedAt
  return at !== undefined && Number.isSafeInteger(at) && at > 0 && at < Number.MAX_SAFE_INTEGER ? at : 0
}

function project(copy?: LocalCopy): Kept | undefined {
  if (!copy) return
  const { savedAt: _, ...kept } = copy
  return kept
}

// A reload can cancel the IndexedDB open request before a transaction starts.
export function preservePending(): void {
  if (!pending) return
  try { sessionStorage.setItem(RECOVERY, encodeProject(pending)) }
  catch (error) { console.warn('Could not preserve the pending edit', error) }
}

function clearPending(): void {
  pending = interrupted = undefined
  sessionStorage.removeItem(RECOVERY)
}

export async function keep(kept: Kept): Promise<void> {
  newest = Math.max(Date.now(), newest + 1)
  const copy = { ...kept, savedAt: newest }
  pending = copy
  await withStore('readwrite', store => {
    const previous = store.get(KEY)
    previous.addEventListener('success', () => {
      // A tab recovery is newer than the last transaction that reached disk.
      const prior = interrupted ?? validCopy(previous.result)
      if (prior) store.put(prior, PREVIOUS)
    })
    return answerOf(store.put(copy, KEY))
  })
  interrupted = undefined
  if (pending === copy) {
    try { clearPending() }
    catch (error) { console.warn('Could not clear the pending edit', error) }
  }
}

export async function recall(): Promise<[Kept | undefined, Kept | undefined]> {
  let recovery: LocalCopy | undefined
  let json: string | null = null
  try {
    json = sessionStorage.getItem(RECOVERY)
    if (json) {
      interrupted = recovery = parseProject(json)
      newest = Math.max(newest, stamp(recovery))
    }
  } catch (error) { console.warn('Could not read the pending edit', error) }
  try {
    const [latest, backup] = await withStore('readonly', store =>
      Promise.all([answerOf<LocalCopy | undefined>(store.get(KEY)), answerOf<LocalCopy | undefined>(store.get(PREVIOUS))]))
    const current = validCopy(latest)
    const prior = validCopy(backup)
    const last = current ?? prior
    const previous = current ? prior : undefined
    newest = Math.max(newest, stamp(last))
    // A read-only tab may still contain an older recovery after a successful commit.
    if (recovery && (!last || stamp(recovery) > stamp(last) ||
      (!stamp(last) && encodeProject(last) !== json))) return [project(recovery), project(last)]
    interrupted = undefined
    return [project(last), project(previous)]
  } catch (error) {
    if (!recovery) throw error
    console.warn('Could not read autosave history', error)
    return [project(recovery), undefined]
  }
}

export function describeFile({ file, handle, origin }: Chosen) {
  const { name, size, lastModified } = origin?.file ?? file
  const sample = sampleOf(origin?.file ?? file)
  return { name, size, lastModified, handle, ...(sample && { sample }), ...(origin && { steps: origin.steps }) }
}

export interface Work {
  readonly marks: number[]
  readonly edit: Edit; readonly words: AllWords
  readonly insets: readonly Inset[]
  readonly background: readonly Layer[]
  readonly view: View
}

const usedSources = (work: Work) => [...new Set(work.edit.map(piece => piece.source))].sort((a, b) => a - b)
const sourceFile = (one: Chosen) => one.origin?.file ?? one.file

export function projectMedia(work: Work, videos: readonly Chosen[]) {
  return [
    ...usedSources(work).map(i => sourceFile(videos[i]!)),
    ...work.background.map(({file}) => sourceFile(originals.get(file)?.source ?? {file})),
    ...work.insets.map(({file}) => file),
  ]
}

export function snapshot(work: Work, videos: readonly Chosen[]): Kept {
  const used = usedSources(work)
  const map = new Map(used.map((source, index) => [source, index]))
  return {
    ...(work.marks.length && { marks: work.marks }),
    files: used.map(index => describeFile(videos[index]!)),
    edit: work.edit.map(piece => ({ ...piece, source: map.get(piece.source)! })),
    words: work.words.filter(word => map.has(word.source)).map(word => ({ ...word, source: map.get(word.source)! })),
    view: work.view, background: work.background.map(describeLayer), insets: work.insets.map(describeInset),
  }
}

export function describeInset({ file, ...settings }: Inset) {
  return { ...describeFile({ file }), ...settings }
}

export function describeLayer({ file, ...settings }: Layer) {
  const original=originals.get(file)
  if(original) return {...describeFile(original.source),...settings,stem:original.stem}
  return { ...describeFile({ file }), ...settings }
}

/** Ask for missing videos, images and sound files together, in any order. */
export async function restore(last: Kept, askAgain: (missing: string[], retry?: Kept) => void, lost: (names: string[], ambiguous?: boolean) => void, tell: (message: string) => void, media?: File[]) {
  const { files, background = [], insets = [] } = last
  const all = [...files, ...background, ...insets]
  const again = media?.map(file => ({file})) ?? await Promise.all(all.map(({ handle }) => handle ? reopen(handle) : null))
  const found = again.map((one, i) => one && isSame(one.file, all[i]!) ? one : null)
  const missing = all.filter((_, i) => !found[i])
  if (missing.length) {
    const names = missing.map(file => file.name)
    if (missing.some(({ handle }) => handle)) {
      askAgain(names, retryMissing(last,found.map(Boolean)))
      return
    }
    askAgain(names)
    const chosen: Chosen[] = background.length || insets.length
      ? (await ask(document.getElementById('restore-files') as HTMLInputElement)).map(file => ({ file }))
      : await chooseFiles(document.getElementById('file') as HTMLInputElement)
    if (!chosen.length) return
    for (const [i, file] of all.entries()) {
      if (found[i]) continue
      const matches = chosen.filter(one => isSame(one.file, file))
      if (matches.length > 1) {
        lost([file.name], true)
        return
      }
      found[i] = matches[0] ?? null
    }
  }
  const absent = all.filter((_, i) => !found[i])
  if (absent.length) {
    lost(absent.map(file => file.name))
    return
  }
  const sounds:File[]=[]
  const rebuilt=new Map<string,File>()
  for(const [i,{stem}] of background.entries()){
    const input=found[files.length+i]!
    if(!stem){ sounds.push(input.file); continue }
    const key=JSON.stringify([background[i]!.stemId===undefined ? i : last.edit.find(p=>p.id===background[i]!.stemId)?.source,
      background[i]!.stemId===undefined,stem.track,stem.from,stem.to])
    const file=rebuilt.get(key) ?? await stemFile(input,stem)
    rebuilt.set(key,file)
    sounds.push(file)
  }
  const layers = background.map(({ at, volume, offset = 0, duration, locked, off, group, row, link, solo, mainId, stemId, skipped, eq, mixGain, gainKeys }, i) =>
    ({ at, volume, offset, mainId, stemId, skipped, eq, mixGain, gainKeys, ...(group && {group}), ...(row && {row}), ...(link && {link}), ...(solo && {solo}), ...(locked && { locked }), ...(off && { off }), ...(duration !== undefined && { duration }), file: sounds[i]! }))
  activeSounds(layers, Infinity)
  const chosen = found.slice(0, files.length) as Chosen[]
  for (const [i, { steps }] of files.entries()) {
    if (!steps?.length) continue
    const prepared = await prepareVP9(chosen[i]!, tell)
    if (!prepared) return
    chosen[i] = prepared
    for (const step of steps) chosen[i] = await derive(chosen[i]!, step)
  }
  return {
    chosen,
    insets: insets.map(({ at, duration, scale, x, y, opacity, offset, rotate, keys, chroma, blend, shape, ease, locked, off, group, row, link }, i) =>
      validate({ ...{blend,shape,ease}, ...(group && {group}), ...(row && {row}), ...(link && {link}), ...(locked && { locked }), ...(off && { off }), at, duration, scale, x, y, opacity, ...(offset !== undefined && { offset }),
        ...(chroma !== undefined && { chroma }), ...(rotate !== undefined && { rotate }), ...(keys !== undefined && { keys }),
        file: found[files.length + background.length + i]!.file })),
    layers,
  }
}

export async function forget(): Promise<void> {
  try {
    clearPending()
  } finally {
    await withStore('readwrite', store => {
      store.delete(PREVIOUS)
      return answerOf(store.delete(KEY))
    })
  }
}

/** Copies may have new timestamps. Older projects only know the name and size. */
export const isSame = (file: File, ref: KeptFile): boolean => file.name === ref.name && file.size === ref.size &&
  (ref.sample === undefined || sampleOf(file) === ref.sample)
