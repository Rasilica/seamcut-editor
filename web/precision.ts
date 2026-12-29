import { lengthOf, type Edit, type Side } from 'seamcut-timeline'

export const MAX_MARKS = 20000
const SAME = .0005

// Normal trim rolls a continuous cut into the neighbour. Ripple keeps that neighbour intact.
export function rippleTrim(edit: Edit, index: number, at: number, side: Side): Edit {
  const piece = edit[index]
  if (!piece || piece.isRemoved || !(piece.from + SAME < at && at < piece.to - SAME)) return edit
  return edit.with(index, { ...piece, [side]: at })
}

export function adjacent(points: number[], now: number, by: -1 | 1) {
  return by > 0 ? points.find(at => at > now + SAME) : points.findLast(at => at < now - SAME)
}

export function toggleMark(points: number[], now: number) {
  const rest = points.filter(at => Math.abs(at - now) > SAME)
  return rest.length === points.length ? [...points, now].sort((a, b) => a - b) : rest
}

export function drawMarks(points: number[], edit: Edit) {
  const total = lengthOf(edit)
  document.getElementById('edit-marks')!.replaceChildren(...points.filter(at => at < total).map(at => {
    const pin = document.createElement('i')
    pin.style.left = 100 * at / total + '%'
    return pin
  }))
}
