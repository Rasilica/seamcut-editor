// Remembers in this browser what was done to which files, but not the files themselves.
import { ask, chooseFiles, reopen, type Chosen } from './files.ts'
import { encodeProject, parseProject } from './project.ts'
import { activeSounds, type View } from 'seamcut/editor'
import { validate, type Inset } from 'seamcut-compose'
import type { Layer } from './background.ts'
import { derive } from './derive.ts'
import type { Step } from './retime.ts'
import type { Edit } from 'seamcut-timeline'
import type { AllWords } from './words.ts'

export interface KeptFile {
  readonly name: string
  readonly size: number
  readonly lastModified?: number
  /** Opens the file again without choosing it, where the browser can do that. */
  readonly handle?: FileSystemFileHandle | undefined
}

export interface Kept {
  readonly files: readonly (KeptFile & { readonly steps?: readonly Step[] })[]
  readonly edit: Edit
  readonly view?: View
  /** Missing in what was kept before there were words. */
  readonly words?: AllWords
  readonly insets?: readonly (KeptFile & Omit<Inset, 'file'>)[]
  readonly background?: readonly (KeptFile & Omit<Layer, 'file'>)[]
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
let pending: Kept | undefined

// A reload can cancel the IndexedDB open request before a transaction starts.
export function preservePending(): void {
  if (!pending) return
  try { sessionStorage.setItem(RECOVERY, encodeProject(pending)) }
  catch (error) { console.warn('Could not preserve the pending edit', error) }
}

function clearPending(): void {
  pending = undefined
  sessionStorage.removeItem(RECOVERY)
}

export async function keep(kept: Kept): Promise<void> {
  pending = kept
  await withStore('readwrite', store => {
    const previous = store.get(KEY)
    previous.addEventListener('success', () => {
      if (previous.result) store.put(previous.result, PREVIOUS)
    })
    return answerOf(store.put(kept, KEY))
  })
  if (pending === kept) {
    try { clearPending() }
    catch (error) { console.warn('Could not clear the pending edit', error) }
  }
}

export async function recall(): Promise<[Kept | undefined, Kept | undefined]> {
  let recovery: Kept | undefined
  let json: string | null = null
  try {
    json = sessionStorage.getItem(RECOVERY)
    if (json) recovery = parseProject(json)
  } catch (error) { console.warn('Could not read the pending edit', error) }
  try {
    const [last, previous] = await withStore('readonly', store =>
      Promise.all([answerOf<Kept | undefined>(store.get(KEY)), answerOf<Kept | undefined>(store.get(PREVIOUS))]))
    if (recovery && (!last || encodeProject(last) !== json)) return [recovery, last]
    return [last, previous]
  } catch (error) {
    if (!recovery) throw error
    console.warn('Could not read autosave history', error)
    return [recovery, undefined]
  }
}

export function describeFile({ file, handle, origin }: Chosen) {
  const { name, size, lastModified } = origin?.file ?? file
  return { name, size, lastModified, handle, ...(origin && { steps: origin.steps }) }
}

export function snapshot(work: { edit: Edit; words: AllWords; view: View; insets: readonly Inset[]; background: readonly Layer[] }, videos: readonly Chosen[]): Kept {
  const used = [...new Set(work.edit.map(piece => piece.source))].sort((a, b) => a - b)
  const map = new Map(used.map((source, index) => [source, index]))
  return {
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
  return { ...describeFile({ file }), ...settings }
}

/** Ask for missing videos, images and sound files together, in any order. */
export async function restore(last: Kept, askAgain: (missing: string[], retry?: Kept) => void, lost: (names: string[]) => void) {
  const { files, background = [], insets = [] } = last
  const all = [...files, ...background, ...insets]
  const again = await Promise.all(all.map(({ handle }) => handle ? reopen(handle) : null))
  const found = again.map((one, i) => one && isSame(one.file, all[i]!) ? one : null)
  const missing = all.filter((_, i) => !found[i])
  if (missing.length) {
    const names = missing.map(file => file.name)
    if (missing.some(({ handle }) => handle)) {
      askAgain(names, { ...last, files: files.map((file, i) => found[i] ? file : { ...file, handle: undefined }) })
      return
    }
    askAgain(names)
    const chosen: Chosen[] = background.length || insets.length
      ? (await ask(document.getElementById('restore-files') as HTMLInputElement)).map(file => ({ file }))
      : await chooseFiles(document.getElementById('file') as HTMLInputElement)
    if (!chosen.length) return
    for (const [i, file] of all.entries()) found[i] ??= chosen.find(one => isSame(one.file, file)) ?? null
  }
  const absent = all.filter((_, i) => !found[i])
  if (absent.length) {
    lost(absent.map(file => file.name))
    return
  }
  const layers = background.map(({ at, volume, offset = 0, duration }, i) =>
    ({ at, volume, offset, ...(duration !== undefined && { duration }), file: found[files.length + i]!.file }))
  activeSounds(layers, Infinity)
  const chosen = found.slice(0, files.length) as Chosen[]
  for (const [i, { steps }] of files.entries()) {
    for (const step of steps ?? []) chosen[i] = await derive(chosen[i]!, step)
  }
  return {
    chosen,
    insets: insets.map(({ at, duration, scale, x, y, opacity, offset, rotate, keys, chroma }, i) =>
      validate({ at, duration, scale, x, y, opacity, ...(offset !== undefined && { offset }),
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

/** The time of a file is not compared, as phones hand out a new copy each time. */
export const isSame = (a: KeptFile | File, b: KeptFile | File): boolean => a.name === b.name && a.size === b.size
