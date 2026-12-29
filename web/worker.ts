// Cuts in the background, where the browser does not slow down when its window is hidden.
import { canEncodeAudio } from 'mediabunny'
import { compose, type Inset } from 'seamcut-compose'
import { extract, retime, type RenderStep } from './retime-worker.ts'
import { unpack } from './transfer.ts'
import { openWorkspace } from './workspace.ts'
import { active, changed, soundsPlain, type View } from 'seamcut/editor'
import { CannotCut, type Background, type Clip, type Reason } from 'seamcut'

interface Workspace {
  readonly tab?: string
  readonly jobId?: string
}

export interface Order extends Workspace {
  readonly collect?: boolean
  clips: Clip[]
  view: View
  insets: readonly Inset[]
  background: readonly Background[]
  only?: 'copy' | undefined
  /** The file that the person chose, or the name of the one to download. */
  to: FileSystemFileHandle | string
}

export interface Prepare extends Workspace {
  readonly step: RenderStep | ({mode:"stem"} & import("./dual.ts").Stem)
  readonly file: File
}

export type Answer =
  | { kind: 'progress'; done: number }
  /** `file` is for downloading, unless the video was saved to a chosen file. */
  | { kind: 'done'; copied: number; encoded: number; file: Blob | null }
  | { kind: 'failed'; reason: Reason | 'transfer' | 'space' | 'unknown'; codec: string | null; message: string }

/** Only workers have this, so it is missing from the types of pages. */
interface SyncFile {
  truncate(size: number): void
  write(data: Uint8Array, options: { at: number }): number
  close(): void
}
type Stored = FileSystemFileHandle & { createSyncAccessHandle(): Promise<SyncFile> }

const SLICE = 64 * 2 ** 20
const BUFFER = 4 * 2 ** 20

/** Firefox takes gigabytes of memory to download a video that consists of slices, but none for a stored one. */
const HAS_TO_STORE = navigator.userAgent.includes('Firefox')

const answer = (message: Answer): void => postMessage(message)

/** A new file in the browser's own storage, which private windows may not have. */
async function storedFile(folder: FileSystemDirectoryHandle | undefined, name: string): Promise<Stored | undefined> {
  if (!folder) return undefined
  try {
    const handle = await folder.getFileHandle(name, { create: true })
    return handle as Stored
  } catch {
    return undefined
  }
}

async function saveTo(chosen: FileSystemFileHandle, video: Blob, onProgress: (done: number) => void): Promise<void> {
  const file = await chosen.createWritable()
  try {
    for (let at = 0; at < video.size; at += SLICE) {
      await file.write(video.slice(at, at + SLICE))
      onProgress(at / video.size)
    }
    await file.close()
  } catch (error) {
    await file.abort().catch(() => {})
    throw error
  }
}

async function store(handle: Stored, video: Blob, onProgress: (done: number) => void): Promise<File> {
  const file = await handle.createSyncAccessHandle()
  try {
    file.truncate(0)
    for (let at = 0; at < video.size; at += BUFFER) {
      const data = await video.slice(at, at + BUFFER).arrayBuffer()
      if (file.write(new Uint8Array(data), { at }) < data.byteLength) throw new DOMException('No space is left.', 'QuotaExceededError')
      ;(data as ArrayBuffer & { transfer?(size: number): ArrayBuffer }).transfer?.(0) // Gives the memory back at once.
      onProgress(at / video.size)
    }
  } finally {
    file.close()
  }
  return handle.getFile()
}

/** Sound of another kind and sound that changes have to be encoded, which Firefox cannot do for AAC on its own. */
async function prepareSound(clips: readonly Clip[], hasBackground: boolean): Promise<void> {
  const isCopied = !hasBackground && new Set(clips.map(({ file }) => file)).size < 2 && clips.every(soundsPlain)
  if (isCopied || (await canEncodeAudio('aac'))) return
  const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
  registerAacEncoder()
}

async function run(order: Order | Prepare): Promise<void> {
  let told = 0
  const tell = (done: number) => {
    if (done < 1 && done - told < 0.002) return
    told = done
    answer({ kind: 'progress', done })
  }
  const folder = typeof crypto.randomUUID === 'function' ? await openWorkspace(order.tab, order.jobId) : undefined
  const name = folder ? crypto.randomUUID() : ''
  if ('step' in order) {
    await prepareSound([], true)
    const dest = await storedFile(folder, name + '.mp4')
    const file = order.step.mode==='stem' ? await extract(order.file,order.step,tell,dest)
      : await retime(order.file, order.step, tell, dest)
    return answer({ kind: 'done', copied: 0, encoded: 0, file })
  }
  const { clips, background, insets = [], view, only, to } = order
  const isChosen = typeof to !== 'string'
  const scratch = await storedFile(folder, `${name}.part`)
  const result = isChosen || !HAS_TO_STORE ? undefined : await storedFile(folder, name)
  const isSavedLater = isChosen || !!result
  const redraw = changed(view) || insets.length > 0
  await prepareSound(clips, redraw || background.length > 0 || active(view.audio))
  const { file: made, copied, encoded } = await compose(clips, {
    scratch, only, view, background, insets, onProgress: done => tell(isSavedLater ? done / 2 : done),
    renderScratch: redraw ? await storedFile(folder, name + '.render') : undefined,
  })
  const onSaved = (done: number) => tell((1 + done) / 2)
  if (isChosen) await saveTo(to, made, onSaved)
  // A File is stored already.
  const download = isChosen ? null : result && !(made instanceof File) ? await store(result, made, onSaved) : made
  answer({ kind: 'done', copied, encoded, file: download })
}

type Message = Prepare | Order | (Omit<Order, 'clips'> & Parameters<typeof unpack>[0])

addEventListener('messageerror', () => {
  answer({ kind: 'failed', reason: 'transfer', codec: null, message: 'Unreadable worker request' })
})

addEventListener('message', ({ data }: MessageEvent<Message>) => {
  Promise.resolve().then(() => run('sources' in data ? { ...data, clips: unpack(data) } : data)).catch((error: unknown) => {
    const isFull = error instanceof DOMException && error.name === 'QuotaExceededError'
    const reason = error instanceof CannotCut ? error.reason : isFull ? 'space' : 'unknown'
    const codec = error instanceof CannotCut ? error.codec : null
    answer({ kind: 'failed', reason, codec, message: error instanceof Error ? error.message : String(error) })
  })
})
