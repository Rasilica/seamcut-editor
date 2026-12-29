import { identify, sampleOf } from './files.ts'
import { encodeProject, MAX_PROJECT, parseProject } from './project.ts'
import type { Kept } from './keep.ts'

function entries(project: Kept) {
  return [...project.files, ...project.background ?? [], ...project.insets ?? []]
}

// SC01 + eight hex digits (UTF-8 JSON length) + JSON + source blobs in restore order.
export function bundle(project: Kept, media: File[]): Blob {
  const json = new Blob([encodeProject(project)])
  const refs = entries(project)
  if (refs.length !== media.length || media.some((file,i) =>
    file.name !== refs[i]!.name || file.size !== refs[i]!.size)) throw Error('Missing source')
  const length = json.size.toString(16).padStart(8,'0')
  const first = new Map<File, number>()
  const indices = media.map((file,i) => {
    if (!first.has(file)) first.set(file,i)
    return first.get(file)!.toString(16).padStart(3,'0')
  })
  if (first.size === media.length) return new Blob(['SC01', length, json, ...media])
  // SC02 adds one 3-digit hex first-use index per entry (at most 768).
  return new Blob(['SC02', length, json, indices.join(''), ...first.keys()])
}

export async function unpack(blob: Blob) {
  const header = await blob.slice(0,12).text()
  if (!/^SC0[12][a-f0-9]{8}$/.test(header)) throw Error('Invalid package')
  const size = parseInt(header.slice(4),16)
  if (size > MAX_PROJECT) throw Error('Oversized manifest')
  let offset = 12 + size
  const project = parseProject(await blob.slice(12,offset).text())
  const media: File[] = []
  const refs = entries(project)
  let indices = ''
  if (header.startsWith('SC02')) {
    const end = offset + refs.length * 3
    indices = await blob.slice(offset,end).text()
    if (indices.length !== end - offset || !/^[a-f0-9]+$/.test(indices)) throw Error('Invalid source table')
    offset = end
  }
  for (const [i,ref] of refs.entries()) {
    const index = indices ? parseInt(indices.slice(i*3,i*3+3),16) : i
    if (index !== i) {
      const prior = media[index]
      if (!prior || prior.name !== ref.name || prior.size !== ref.size ||
          (ref.sample && ref.sample !== sampleOf(prior))) throw Error('Invalid shared source')
      media.push(prior)
      continue
    }
    if (ref.size > blob.size - offset) throw Error('Truncated package')
    const file = new File([blob.slice(offset,offset + ref.size)],ref.name)
    offset += ref.size
    await identify(file)
    if (ref.sample && ref.sample !== sampleOf(file)) throw Error('Source mismatch')
    media.push(file)
  }
  if (offset !== blob.size) throw Error('Unexpected package data')
  return { project, media }
}
