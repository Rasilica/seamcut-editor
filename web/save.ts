import type { Answer, Order, Prepare } from './worker.ts'
import type { Chosen } from './files.ts'
import type { Outcome } from './outcome.ts'
import { pack } from './transfer.ts'
import { discardJob, workspace } from './workspace.ts'
export { tidy } from './workspace.ts'

const LONGEST_NAME = 200

export class SaveFailed extends Error {
  readonly answer: Extract<Answer, { kind: 'failed' }>
  constructor(answer: Extract<Answer, { kind: 'failed' }>) {
    super(answer.message)
    this.answer = answer
  }
}

export interface Saving {
  /** Resolves with the counts, or null when it was stopped. */
  done: Promise<Extract<Answer, { kind: 'done' }> | null>
  stop(): void
  release(): void
}

const TYPES: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/x-matroska' }

/** `holiday.mp4` becomes `holiday (cut).mp4`. The new video is the same kind of file as `like`. */
function nameFor(name: string, like: string): { base: string; extension: string } {
  const [, base = name] = /^(.*)\.\w+$/.exec(name) ?? []
  const extension = /\.(\w+)$/.exec(like)?.[1]!.toLowerCase() ?? 'mp4'
  const kept = extension === 'webm' ? 'mkv' : extension
  return { base: base.slice(0, LONGEST_NAME) + ' (cut)', extension: Object.hasOwn(TYPES, kept) ? kept : 'mp4' }
}

/**
 * Asks where to save, where the browser can. Must be called while a click is handled.
 * Returns null when the person changes their mind.
 */
export async function chooseTarget(name: string, like: string): Promise<FileSystemFileHandle | string | null> {
  const { base, extension } = nameFor(name, like)
  if (!('showSaveFilePicker' in window)) return `${base}.${extension}`
  const ask = window.showSaveFilePicker as (options: object) => Promise<FileSystemFileHandle>
  try {
    return await ask({ suggestedName: `${base}.${extension}`, types: [{ accept: { [TYPES[extension]!]: [`.${extension}`] } }] })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}

/** Protect every source, including the originals behind retimed clips and inactive layers. */
export async function isInput(to: FileSystemFileHandle, inputs: readonly Chosen[]): Promise<boolean> {
  let existing: File | undefined
  for (const { handle, file, origin } of inputs) {
    if (handle) {
      if (await to.isSameEntry(handle)) return true
      continue
    }
    // A plain file input exposes no path. Refuse an indistinguishable destination.
    const source = origin?.file ?? file
    if (to.name !== source.name) continue
    existing ??= await to.getFile()
    if (existing.size === source.size && existing.lastModified === source.lastModified) return true
  }
  return false
}

/** Stop is available while the encoder check is pending, before a worker exists. */
export function prepareExport(name: string, like: string, outcome: Promise<Outcome>, stop: HTMLButtonElement, inputs: readonly Chosen[]) {
  const stopped = new Promise<null>(resolve => { stop.onclick = () => resolve(null) })
  const destination = chooseTarget(name, like).then(async to => {
    if (!to) return
    if (typeof to !== 'string' && await isInput(to, inputs)) return 'source' as const
    return { to, ...await outcome }
  })
  return Promise.race([destination, stopped])
}

export function download(name: string, video: Blob): void {
  const href = URL.createObjectURL(video)
  Object.assign(document.createElement('a'), { href, download: name }).click()
  // Let the browser start reading the download before releasing our reference.
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}

export function save(order: Order | Prepare, onProgress: (done: number) => void): Saving {
  // A worker from a blob is under the rules of the page, so it cannot connect to other servers either.
  const script = new Blob([`import ${JSON.stringify(new URL('worker.js', import.meta.url))}`], { type: 'text/javascript' })
  const address = URL.createObjectURL(script)
  let worker: Worker
  try { worker = new Worker(address, { type: 'module' }) }
  catch (error) { URL.revokeObjectURL(address); throw error }
  let stopped = false
  let retained: { tab: string; id: string } | undefined
  let scratch: { tab: string; id: string } | undefined
  let stop = () => {}
  const done = new Promise<Extract<Answer, { kind: 'done' }> | null>((resolve, reject) => {
    stop = () => { stopped = true; resolve(null) }
    const job = 'clips' in order ? { ...order, ...pack(order.clips) } : order
    workspace().then(tab => {
      if (stopped) return
      if (tab) scratch = { tab, id: crypto.randomUUID() }
      worker.postMessage({ ...job, tab, jobId: scratch?.id })
    }).catch(reject)
    worker.addEventListener('messageerror', () => reject(new DOMException('Unreadable worker reply', 'DataCloneError')))
    worker.onerror = event => reject(new Error(event.message))
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (stopped) return
      try {
        if (data.kind === 'progress') return onProgress(data.done)
        if (data.kind === 'failed') return reject(new SaveFailed(data))
        if ('to' in order && !order.collect && typeof order.to === 'string') download(order.to, data.file!)
        // Downloads and prepared clips may still read their backing files.
        if (data.file) {
          if ('step' in order && order.step.mode === 'proxy') retained = scratch
          scratch = undefined
        }
        resolve(data)
      } catch (error) {
        reject(error)
      }
    }
  }).finally(() => {
    worker.terminate()
    URL.revokeObjectURL(address)
    if (scratch) void discardJob(scratch.tab, scratch.id)
  })
  return { done, stop, release() {
    if (retained) void discardJob(retained.tab,retained.id)
    retained = undefined
  } }
}
