// Gets video files from the person, with what is needed to open them again another day if there is such a thing.

import type { Step } from './retime.ts'
import { isSubtitleFile } from './subtitles.ts'

export interface Chosen {
  readonly origin?: { readonly file: File; readonly steps: readonly Step[] }
  readonly file: File
  readonly handle?: FileSystemFileHandle | undefined
}

const ENDINGS = ['.mp4', '.m4v', '.mov', '.mkv', '.webm']

type Picker = (options: object) => Promise<FileSystemFileHandle[]>
type WithPermission = FileSystemFileHandle & { requestPermission?(options: { mode: 'read' }): Promise<PermissionState> }
type WithHandle = DataTransferItem & { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> }

// A bounded local sample distinguishes same-name recordings without reading a large video in full.
const samples = new WeakMap<File, string>()
export const sampleOf = (file: File) => samples.get(file)

export async function identify(file: File): Promise<File> {
  if (samples.has(file)) return file
  const block = 4096
  const middle = Math.floor((file.size - block) / 2)
  const sample = file.size <= 3 * block ? file : new Blob([
    file.slice(0, block), file.slice(middle, middle + block), file.slice(-block),
  ])
  // FNV-1a is a matching hint, not an integrity check.
  let value = 0xcbf29ce484222325n
  for (const byte of new Uint8Array(await sample.arrayBuffer())) {
    value = BigInt.asUintN(64, (value ^ BigInt(byte)) * 0x100000001b3n)
  }
  samples.set(file, value.toString(16).padStart(16, '0'))
  return file
}

const withFile = async (handle: FileSystemFileHandle): Promise<Chosen> => ({ file: await identify(await handle.getFile()), handle })

/** Has to be called while a click is handled. Empty when the person changes their mind. */
export async function chooseFiles(input: HTMLInputElement): Promise<Chosen[]> {
  if ('showOpenFilePicker' in window) {
    try {
      const handles = await (window.showOpenFilePicker as Picker)({ multiple: true, types: [{ accept: { 'video/*': ENDINGS } }] })
      return await Promise.all(handles.map(withFile))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return []
      throw error
    }
  }
  return (await ask(input)).map(file => ({ file }))
}

/** Guard the picker and the first file reads, before the editor can start opening the videos. */
export function onChoose(input: HTMLInputElement, current: () => object | null, stale: () => void, describe: (error: unknown) => void) {
  let request = 0
  return (use: (chosen: Chosen[]) => Promise<void>) => async (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement
    if (button.getAttribute('aria-busy') === 'true') return
    const before = current(), id = ++request
    button.setAttribute('aria-busy', 'true')
    try {
      const files = await chooseFiles(input)
      if (!files.length || id !== request) return
      if (current() !== before) return stale()
      await use(files)
    } catch (error) {
      if (id === request) describe(error)
    } finally {
      button.removeAttribute('aria-busy')
    }
  }
}

/** Files that need not be opened again another day. Empty when the person changes their mind. */
export const ask = (input: HTMLInputElement): Promise<File[]> => new Promise(resolve => {
  input.onchange = () => {
    const files = [...(input.files ?? [])]
    input.value = ''
    resolve(['file', 'restore-files', 'audio-file', 'inset-file'].includes(input.id) ? Promise.all(files.map(identify)) : files)
  }
  input.oncancel = () => resolve([])
  input.click()
})

interface Drop {
  current(): object | null
  stale(): void
  describe(error: unknown): void
  add(files: Chosen[]): Promise<void>
  captions(files: File[], incoming: File[]): Promise<void>
}

export function onDrop(editor: Drop): void {
  addEventListener('dragover', event => {
    event.preventDefault()
    document.body.classList.add('dropping')
  })
  addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('dropping') })
  addEventListener('drop', event => {
    event.preventDefault()
    document.body.classList.remove('dropping')
    if (!event.dataTransfer) return
    const before = editor.current()
    droppedFiles(event.dataTransfer).then(async dropped => {
      if (editor.current() !== before) return editor.stale()
      const videos = dropped.filter(one => !isSubtitleFile(one.file))
      if (videos.length) await editor.add(videos)
      const captions = dropped.map(one => one.file).filter(isSubtitleFile)
      if (captions.length) await editor.captions(captions, videos.map(one => one.file))
    }).catch(editor.describe)
  })
}

/** Has to be called while the event is handled, as what was dropped is gone afterwards. */
export async function droppedFiles({ items }: DataTransfer): Promise<Chosen[]> {
  const dropped = [...items].filter(({ kind }) => kind === 'file').map((item: WithHandle) => ({ file: item.getAsFile(), handle: item.getAsFileSystemHandle?.() }))
  const all = await Promise.all(dropped.map(async ({ file, handle }): Promise<Chosen | null> => {
    const found = await handle?.catch(() => null)
    return found?.kind === 'file' ? withFile(found as FileSystemFileHandle) : file && { file: await identify(file) }
  }))
  return all.filter(one => one !== null)
}

/** Opens a file from an earlier visit. Null if it is gone or the person does not allow it. */
export async function reopen(handle: WithPermission): Promise<Chosen | null> {
  try {
    if ((await handle.requestPermission?.({ mode: 'read' })) === 'denied') return null
    return await withFile(handle)
  } catch (error) {
    console.warn(error) // It was moved or deleted.
    return null
  }
}

export function bindDrop(zone:HTMLElement, add:(files:File[])=>void) {
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')}
  zone.ondragleave=()=>zone.classList.remove('over')
  zone.ondrop=e=>{
    e.preventDefault()
    e.stopPropagation()
    document.body.classList.remove('dropping')
    zone.classList.remove('over')
    if (e.dataTransfer?.files.length) add([...e.dataTransfer.files])
  }
}
