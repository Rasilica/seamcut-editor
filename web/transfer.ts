import type { Clip } from 'seamcut'

export function pack(clips: readonly Clip[]) {
  const ids = new Map<Blob, number>()
  const ranges = clips.map(({ file, ...rest }) => {
    if (!ids.has(file)) ids.set(file, ids.size)
    return { ...rest, file: ids.get(file)! }
  })
  return { sources: [...ids.keys()], clips: ranges }
}

export function unpack({ clips, sources }: ReturnType<typeof pack>): Clip[] {
  return clips.map(({ file: index, ...rest }) => {
    const file = sources[index]
    if (!Number.isSafeInteger(index) || !(file instanceof Blob)) throw new RangeError('Missing clip source.')
    return { ...rest, file }
  })
}
