// Gets video files from the person, with what is needed to open them again another day if there is such a thing.

import type { Step } from './retime.ts'

export interface Chosen {
  readonly origin?: { readonly file: File; readonly steps: readonly Step[] }
  readonly file: File
  readonly handle?: FileSystemFileHandle | undefined
}

const ENDINGS = ['.mp4', '.m4v', '.mov', '.mkv', '.webm']

type Picker = (options: object) => Promise<FileSystemFileHandle[]>
type WithPermission = FileSystemFileHandle & { requestPermission?(options: { mode: 'read' }): Promise<PermissionState> }
type WithHandle = DataTransferItem & { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> }

const withFile = async (handle: FileSystemFileHandle): Promise<Chosen> => ({ file: await handle.getFile(), handle })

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

/** Files that need not be opened again another day. Empty when the person changes their mind. */
export const ask = (input: HTMLInputElement): Promise<File[]> => new Promise(resolve => {
  input.onchange = () => {
    const files = [...(input.files ?? [])]
    input.value = ''
    resolve(files)
  }
  input.oncancel = () => resolve([])
  input.click()
})

export function onDrop(takeDropped: (files: Chosen[]) => Promise<void>, describe: (error: unknown) => void): void {
  addEventListener('dragover', event => {
    event.preventDefault()
    document.body.classList.add('dropping')
  })
  addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('dropping') })
  addEventListener('drop', event => {
    event.preventDefault()
    document.body.classList.remove('dropping')
    if (!event.dataTransfer) return
    droppedFiles(event.dataTransfer).then(takeDropped).catch(describe)
  })
}

/** Has to be called while the event is handled, as what was dropped is gone afterwards. */
export async function droppedFiles({ items }: DataTransfer): Promise<Chosen[]> {
  const dropped = [...items].filter(({ kind }) => kind === 'file').map((item: WithHandle) => ({ file: item.getAsFile(), handle: item.getAsFileSystemHandle?.() }))
  const all = await Promise.all(dropped.map(async ({ file, handle }): Promise<Chosen | null> => {
    const found = await handle?.catch(() => null)
    return found?.kind === 'file' ? withFile(found as FileSystemFileHandle) : file && { file }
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
