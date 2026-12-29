// Visible pictures must survive even on very wide displays to avoid decoding them repeatedly.
export function trimPictures(cache: Map<string, HTMLCanvasElement | OffscreenCanvas | null>, visible: ReadonlySet<string>) {
  let bytes = 0
  for (const canvas of cache.values()) if (canvas) bytes += canvas.width * canvas.height * 4
  for (const [key, canvas] of cache) {
    if (bytes <= 24 * 1024 * 1024 && cache.size <= 600) break
    if (visible.has(key)) continue
    if (canvas) {
      bytes -= canvas.width * canvas.height * 4
      canvas.width = 0
    }
    cache.delete(key)
  }
}

export function touchPictures<T>(cache:Map<string,T>, visible:ReadonlySet<string>) {
  for (const key of visible) {
    const picture = cache.get(key)
    if (picture !== undefined && cache.delete(key)) cache.set(key,picture)
  }
}
