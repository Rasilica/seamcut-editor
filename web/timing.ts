import { lengthOf, startOf, type Edit, type Part, type Plan, type Side } from 'seamcut-timeline'

/** Keep the same source frame after an edit, preferring the same piece if it still exists. */
export function whereIs(next: Edit, id: number, source: number, time: number, previous: number): number {
  const includes = (piece: Edit[number]) => piece.source === source && piece.from <= time + .0005 && time < piece.to - .0005
  const same = indexOfId(next, id)
  const index = same >= 0 && includes(next[same]!) ? same : next.findIndex(includes)
  return index < 0 ? Math.min(previous, lengthOf(next)) : startOf(next, index) + time - next[index]!.from
}

const indexes = new WeakMap<Edit, ReadonlyMap<number, number>>()

export function indexOfId(edit: Edit, id: number): number {
  const known = indexes.get(edit)
  if (known) return known.get(id) ?? -1
  const byId = new Map<number, number>()
  for (const [index, piece] of edit.entries()) byId.set(piece.id, index)
  indexes.set(edit, byId)
  return byId.get(id) ?? -1
}

function firstMatch(length: number, match: (i: number) => boolean): number {
  let low = 0
  let high = length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (match(mid)) high = mid
    else low = mid + 1
  }
  return low
}

export function playingIndex(edit: Edit, { ids }: Part, time: number): number {
  const at = firstMatch(ids.length, i => time < edit[indexOfId(edit, ids[i]!)]!.to - .0005)
  return indexOfId(edit, ids[at]!)
}

/** The lower ruler is in output seconds. Multiply by playback speed before looking up the source. */
export function sourceTime(edit: Edit, plan: Plan, time: number): number {
  const part = plan[firstMatch(plan.length, i => plan[i]!.at > time) - 1]
  if (!part) return 0
  const local = part.from + Math.min(time - part.at, part.to - part.from)
  const at = firstMatch(part.ids.length, i => edit[indexOfId(edit, part.ids[i]!)]!.from > local)
  const index = indexOfId(edit, part.ids[at - 1]!)
  return startOf(edit, index) + local - edit[index]!.from
}

export const lengths = new WeakMap<File, number>()

interface Timing {
  readonly at: number
  readonly duration?: number
  readonly offset?: number
}

export const span = ({ duration = Infinity, offset = 0 }: Timing, length: number) => Math.min(duration, length - offset)

const round = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, round(n)))

/** Dragging the beginning of a recording trims it. A still picture can always extend to the left. */
export function adjustTime(layer: Timing, length: number, side: Side | null, time: number, end: number) {
  const { at, offset = 0 } = layer
  const duration = span(layer, length)
  const stop = Math.min(at + duration, end)
  if (side === 'from') {
    const start = clamp(time, length === Infinity ? 0 : Math.max(0, at - offset), round(stop - .01))
    return { at: start, offset: length === Infinity ? 0 : round(offset + start - at), duration: Math.max(.01, round(at + duration - start)) }
  }
  if (side === 'to') {
    return { at, offset, duration: clamp(time - at, .01, round(Math.min(end - at, length - offset))) }
  }
  // A file spanning the whole edit still needs to be movable, even if its tail is clipped.
  const latest = duration >= end || at + duration > end ? end - .01 : end - duration
  return { at: clamp(time, 0, round(latest)), duration, offset }
}

// Match sourceTime: the incoming part owns the overlap, even across merged cuts.
export function outputRow(edit: Edit, plan: Plan, speed: number) {
  return plan.flatMap((part, i) => {
    const limit = plan[i + 1]?.at ?? Infinity
    return part.ids.flatMap(id => {
      const index = indexOfId(edit, id)
      const piece = edit[index]!
      const at = part.at + (piece.from - part.from)
      const end = Math.min(limit, part.at + (piece.to - part.from))
      return end > at ? [{index, at: at / speed, end: end / speed}] : []
    })
  })
}

export function dropTarget(row: ReturnType<typeof outputRow>, index: number, time: number) {
  const before = row.find(c => c.index < index && time < (c.at + c.end) / 2)
  if (before) return {index: before.index, line: before.at}
  const after = row.findLast(c => c.index > index && time >= (c.at + c.end) / 2)
  if (after) return {index: after.index, line: after.end}
}
