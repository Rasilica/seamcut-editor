const CACHE = 'seamcut-tmp-v1'
const isTab = (name: unknown): name is string => typeof name === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(name)
let space: Promise<string | undefined> | undefined

// Keep the tab's scratch files alive while downloads and derived clips still refer to them.
export function workspace(): Promise<string | undefined> {
  return space ??= new Promise(resolve => {
    if (!navigator.locks || !navigator.storage?.getDirectory) return resolve(undefined)
    const tab = crypto.randomUUID()
    navigator.locks.request(CACHE + '/' + tab, async () => {
      resolve(tab)
      await new Promise<void>(() => {}) // Released by the browser when this page goes away.
    }).catch(() => resolve(undefined))
  })
}

// iOS Safari cannot send a directory handle to a worker.
export async function openWorkspace(tab: string | undefined): Promise<FileSystemDirectoryHandle | undefined> {
  if (tab === undefined) return undefined
  if (!isTab(tab)) throw new RangeError('Invalid editor tab id')
  if (!navigator.storage?.getDirectory) return undefined
  try {
    const root = await navigator.storage.getDirectory()
    const cache = await root.getDirectoryHandle(CACHE, { create: true })
    return await cache.getDirectoryHandle(tab, { create: true })
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    return undefined
  }
}

export async function tidy(): Promise<void> {
  if (!navigator.locks || !navigator.storage?.getDirectory) return
  const cache = await (await navigator.storage.getDirectory()).getDirectoryHandle(CACHE)
  for await (const [name, item] of cache.entries()) {
    if (item.kind !== 'directory' || !isTab(name)) continue
    await navigator.locks.request(CACHE + '/' + name, { ifAvailable: true }, async lock => {
      if (lock) await cache.removeEntry(name, { recursive: true })
    })
  }
}
