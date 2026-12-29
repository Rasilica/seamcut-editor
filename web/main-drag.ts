import type {Edit, Side} from 'seamcut-timeline'
import {dropTarget, type outputRow} from './timing.ts'

export interface MainEditor {
  pause(): void
  move(index: number, to: number): void
  trim(index: number, side: Side, time: number): void
  limit(index: number, side: Side, time: number): Edit
}

export function bindMain(button: HTMLButtonElement, editor: MainEditor, row: ReturnType<typeof outputRow>,
  clip: ReturnType<typeof outputRow>[number], edit: Edit, speed: number, scale: number, guides?: () => number[]) {
  const {index, at, end} = clip
  const piece = edit[index]!
  for (const side of ['from', 'to']) {
    const handle = document.createElement('i')
    handle.dataset['edge'] = side
    button.append(handle)
  }
  let moved = false
  button.addEventListener('click', event => {
    if (moved && event.detail) event.stopImmediatePropagation()
  }, true)
  button.onpointerdown = down => {
    if (!down.isPrimary || down.button !== 0) return
    moved = false
    const side = (down.target as HTMLElement).dataset['edge'] as Side | undefined
    const parent = button.parentElement!
    const guide = document.createElement('b')
    button.setPointerCapture(down.pointerId)
    const update = (event: PointerEvent) => {
      const x = event.clientX - parent.getBoundingClientRect().left
      let delta = (event.clientX - down.clientX) / scale * speed
      if (side && guides && !event.altKey) {
        const origin = side === 'from' ? at : end
        const edge = origin + delta / speed
        let best = 7 / scale
        for (const point of guides()) {
          const distance = Math.abs(point - edge)
          if (distance < best) {
            best = distance
            delta = (point - origin) * speed
          }
        }
      }
      const target = side ? undefined : dropTarget(row, index, x / scale)
      const time = side ? editor.limit(index, side, piece[side] + delta)[index]![side] : 0
      const line = side ? (side === 'from' ? at : end) + (time - piece[side]) / speed : target?.line
      guide.hidden = line === undefined
      guide.style.left = (line ?? 0) * scale + 'px'
      return {target, time}
    }
    button.onpointermove = event => {
      if (event.pointerId !== down.pointerId) return
      if (!moved) {
        if (Math.abs(event.clientX - down.clientX) < 4) return
        moved = true
        editor.pause()
        button.classList.add('dragging')
        parent.append(guide)
      }
      update(event)
    }
    const clear = () => {
      guide.remove()
      button.classList.remove('dragging')
      button.onpointermove = button.onpointerup = button.onlostpointercapture = null
    }
    button.onlostpointercapture = clear
    button.onpointerup = event => {
      if (event.pointerId !== down.pointerId) return
      clear()
      if (!moved || !button.isConnected) return
      const {target, time} = update(event)
      if (side && time !== piece[side]) editor.trim(index, side, time)
      else if (target) editor.move(index, target.index)
    }
  }
}
