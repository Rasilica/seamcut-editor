import { clock, cutAt, lengthOf, placeAt, startOf, type Edit, type Piece, type Side } from 'seamcut-timeline'
import type { Video } from './video.ts'

const SAME = .0005

/** Both limits are on the uncollapsed timeline. Existing exclusions stay excluded. */
export function editRange(edit: Edit, from: number, to: number, keep: boolean): Edit {
  if (!(from >= 0 && from + SAME < to && to <= lengthOf(edit) + SAME)) return edit
  let pieces = edit
  for (const at of [from, to]) {
    const { index, time } = placeAt(pieces, at)
    if (!pieces[index]?.isRemoved) pieces = cutAt(pieces, index, time)
  }
  const next = pieces.map((piece, index) => {
    const at = startOf(pieces, index)
    const inside = at >= from - SAME && at < to - SAME
    return piece.isRemoved || inside === keep ? piece : { ...piece, isRemoved: true }
  })
  return next.every(piece => piece.isRemoved) || next.every((piece, i) => piece === pieces[i]) ? edit : next
}

interface RangeControls {
  edit(): Edit
  now(): number
  ready(command: () => void): void
  pause(): void
  videoOf(piece: Piece): Video
  placeToCut(video: Video, time: number): Promise<number>
  change(edit: Edit, at: number): void
  describe(error: unknown): void
  text: Record<string, string>
}

export function bindRange(on: RangeControls) {
  const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!
  const toggle = button('range-toggle'), remove = button('range-remove'), keep = button('range-keep')
  const tools = document.getElementById('range-tools')!, band = document.getElementById('range-band')!
  const duration = document.getElementById('range-duration')!
  let source: Edit | null = null
  let marks: Partial<Record<Side, number>> = {}
  const pending: Partial<Record<Side, symbol>> = {}

  function draw() {
    const { from, to } = marks
    const ready = from !== undefined && to !== undefined
    const total = lengthOf(on.edit())
    const left = from ?? to ?? 0
    const time = (value?: number) => value === undefined ? '–:––.––' : clock(value, 2)
    document.getElementById('range-in')!.textContent = time(from)
    document.getElementById('range-out')!.textContent = time(to)
    band.hidden = from === undefined && to === undefined
    band.style.left = (total ? 100 * left / total : 0) + '%'
    band.style.width = (ready && to > from ? 100 * (to - from) / total : 0) + '%'
    keep.disabled = !ready || editRange(on.edit(), from, to, true) === on.edit()
    remove.disabled = !ready || editRange(on.edit(), from, to, false) === on.edit()
    duration.textContent = ready ? to > from ? time(to - from) : on.text.rangeOrder! : on.text.rangeHint!
  }

  function open(show: boolean) {
    if (show && !on.edit().length) return
    if (show && source === on.edit()) return
    if (!show && tools.contains(document.activeElement)) toggle.focus({ preventScroll: true })
    source = show ? on.edit() : null
    tools.hidden = !show
    toggle.setAttribute('aria-expanded', String(show))
    marks = {}
    delete pending.from
    delete pending.to
    draw()
  }

  function mark(side: Side) {
    const edit = on.edit()
    if (!edit.length) return
    on.pause()
    open(true)
    const ticket = pending[side] = Symbol()
    const current = () => pending[side] === ticket && on.edit() === edit
    delete marks[side]
    draw()
    on.ready(() => { if (current()) void readMark(edit, side, current) })
  }

  async function readMark(edit: Edit, side: Side, current: () => boolean) {
    const { index, time } = placeAt(edit, on.now())
    const piece = edit[index]!
    const video = on.videoOf(piece)
    try {
      const picture = await video.single.at(time)
      if (!current()) return
      const edge = side === 'from' ? picture.timestamp : picture.timestamp + picture.duration
      const wanted = Math.max(piece.from, Math.min(piece.to, edge))
      const cut = wanted <= piece.from + SAME ? piece.from : wanted >= piece.to - SAME ? piece.to : await on.placeToCut(video, wanted)
      if (!current()) return
      if (Math.abs(cut - wanted) > SAME) {
        duration.textContent = on.text.rangeKey!
        return
      }
      marks = { ...marks, [side]: startOf(edit, index) + (cut - piece.from) }
      draw()
    } catch (error) {
      if (current()) on.describe(error)
    }
  }

  function apply(inside: boolean) {
    const { from, to } = marks
    if (source !== on.edit() || from === undefined || to === undefined) return
    on.pause()
    on.change(editRange(source, from, to, inside), from)
  }

  toggle.onclick = () => open(source === null)
  button('mark-in').onclick = () => void mark('from')
  button('mark-out').onclick = () => void mark('to')
  button('range-close').onclick = () => open(false)
  keep.onclick = () => apply(true)
  remove.onclick = () => apply(false)
  return () => { if (source && source !== on.edit()) open(false) }
}
