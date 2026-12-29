import type { Side } from 'seamcut-timeline'

interface Span {
  readonly locked?: boolean
  readonly key: string
  readonly at: number
  readonly length: number
  readonly row: number
}

interface OnLane<Bar> {
  guides?(): readonly number[]
  needle(): number
  info(bar: Bar): { id: number; text: string; isTrack?: boolean | undefined }
  labelOf(bar: Bar): string
  choose(bar: Bar, time: number): void
  pull(bar: Bar, side: Side | null, time: number, y: number): void
  /** Leaves it as it was shown last, or as it was before. */
  letGo(isDone: boolean): void
  nudge(bar: Bar, by: -1 | 1, isFar: boolean): void
  erase(bar: Bar): void
  write(bar: Bar): void
}

/** A shorter way is a click. */
const LEAST_WAY = 4

interface Drag<Bar> {
  readonly bar: Bar
  readonly side: Side | null
  readonly pointer: number
  readonly y: number
  readonly x: number
  isMoving: boolean
}

export class Lane<Bar extends Span> {
  private readonly place: HTMLElement
  private readonly on: OnLane<Bar>
  private readonly boxes = new Map<string, HTMLElement>()
  private bars: readonly Bar[] = []
  private scale = 1
  private current: number | null = null
  private drag: Drag<Bar> | null = null

  constructor(place: HTMLElement, on: OnLane<Bar>) {
    this.place = place
    this.on = on
    place.onpointerdown = event => {
      const bar = this.barOf(event)
      if (!bar || event.button !== 0 || this.drag) return
      this.boxes.get(bar.key)?.focus({ preventScroll: true })
      place.setPointerCapture(event.pointerId)
      const side = (event.target as HTMLElement).dataset['side'] as Side | undefined
      this.drag = { bar, side: side ?? null, pointer: event.pointerId, x: event.clientX, y:event.clientY, isMoving: false }
    }
    place.onpointermove = event => {
      const { drag } = this
      if (drag?.pointer !== event.pointerId) return
      const way = event.clientX - drag.x
      drag.isMoving ||= Math.abs(way) >= LEAST_WAY || (place.id === 'tracks' && !drag.side && Math.abs(event.clientY-drag.y)>=LEAST_WAY)
      if (!drag.isMoving || drag.bar.locked) return
      const time = drag.bar.at + (drag.side === 'to' ? drag.bar.length : 0) + way / this.scale
      const enabled = !event.altKey && (document.getElementById('snap') as HTMLInputElement).checked
      const vertical = place.id === 'tracks' && !drag.side && Math.abs(way) < LEAST_WAY
      on.pull(drag.bar, drag.side, vertical ? drag.bar.at : this.snap(drag, time, enabled), event.clientY)
    }
    place.onpointerup = event => {
      if (this.drag?.pointer !== event.pointerId) return
      const { bar, isMoving } = this.drag
      if (!isMoving) on.choose(bar, (event.clientX - place.getBoundingClientRect().left) / this.scale)
      this.letGo(true)
      this.focus(this.on.info(bar).id)
    }
    place.onlostpointercapture = () => this.letGo(false)
    // Screen readers click without a pointer.
    place.onclick = event => {
      const bar = event.detail === 0 && this.barOf(event)
      if (bar) on.choose(bar, bar.at)
    }
    place.onkeydown = event => this.press(event)
  }

  /** `scale` are the pixels for each second. */
  show(bars: readonly Bar[], scale = this.scale): void {
    const previous = scale === this.scale ? this.bars : []
    this.bars = bars
    this.scale = scale
    const rows = bars.reduce((most, { row }) => Math.max(most, row + 1), 0)
    this.place.hidden = !rows
    this.place.style.setProperty('--rows', String(rows))
    const keys = new Set(bars.map(({ key }) => key))
    for (const [key, box] of this.boxes) if (!keys.has(key)) {
      box.remove()
      this.boxes.delete(key)
    }
    for (const [i, bar] of bars.entries()) {
      const box = this.boxes.get(bar.key) ?? this.makeBox(bar.key)
      if (this.place.children[i] !== box) this.place.insertBefore(box, this.place.children[i] ?? null)
      const old = previous[i]
      const info = this.on.info(bar)
      // Editing a cue preserves the other cues, even though their bars are rebuilt.
      if (old?.key === bar.key && old.at === bar.at && old.length === bar.length &&
          old.row === bar.row && old.locked === bar.locked && this.on.info(old) === info) continue
      box.style.insetInlineStart = `${bar.at * scale}px`
      box.style.inlineSize = `${bar.length * scale}px`
      box.style.setProperty('--row', String(bar.row))
      box.classList.toggle('track', !!info.isTrack)
      box.firstElementChild!.textContent = info.text
      box.setAttribute('aria-disabled', String(!!bar.locked))
      box.title = this.on.labelOf(bar)
      box.setAttribute('aria-label', box.title)
    }
    this.refreshMark()
  }

  /** Tab reaches one bar. Up and down reach the others. */
  mark(id: number | null): void {
    if (this.current === id) return
    this.current = id
    this.refreshMark()
  }

  private refreshMark(): void {
    const id = this.current
    const reached = this.bars.find(bar => this.on.info(bar).id === id) ?? this.bars[0]
    for (const bar of this.bars) {
      const box = this.boxes.get(bar.key)!
      const stop = bar === reached ? 0 : -1
      if (box.tabIndex !== stop) box.tabIndex = stop
      const active = this.on.info(bar).id === id
      if (active !== box.hasAttribute('aria-current')) {
        if (active) box.setAttribute('aria-current', 'true')
        else box.removeAttribute('aria-current')
      }
    }
  }

  focus(id: number): void {
    const bar = this.bars.find(bar => this.on.info(bar).id === id)
    if (bar) this.boxes.get(bar.key)!.focus({ preventScroll: true })
  }

  private makeBox(key: string): HTMLElement {
    const box = document.createElement('div')
    box.setAttribute('role', 'button')
    box.tabIndex = -1
    box.dataset['key'] = key
    const ends = (['from', 'to'] as const).map(side => Object.assign(document.createElement('i'), { className: side }))
    for (const end of ends) end.dataset['side'] = end.className
    box.append(document.createElement('span'), ...ends)
    this.boxes.set(key, box)
    return box
  }

  private barOf({ target }: Event): Bar | undefined {
    const key = target instanceof Element ? target.closest<HTMLElement>('[data-key]')?.dataset['key'] : undefined
    return this.bars.find(bar => bar.key === key)
  }

  private press(event: KeyboardEvent): void {
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape') return this.letGo(false)
    const bar = this.barOf(event)
    if (!bar || event.metaKey || event.ctrlKey) return
    const goTo = (next: Bar | undefined) => {
      if (!next) return
      this.on.choose(next, next.at)
      this.focus(this.on.info(next).id)
    }
    const index = this.bars.indexOf(bar)
    const nudge = (by: -1 | 1) => {
      this.on.nudge(bar, by, event.shiftKey)
      this.focus(this.on.info(bar).id)
    }
    const erase = () => {
      this.on.erase(bar)
      const next = this.bars[Math.min(index, this.bars.length - 1)]
      if (next) this.focus(this.on.info(next).id)
    }
    // Without Alt, these two move the needle as everywhere else.
    const keys: Record<string, () => void> = event.altKey ? { ArrowLeft: () => nudge(-1), ArrowRight: () => nudge(1) } : {
      ArrowUp: () => goTo(this.bars[index - 1]),
      ArrowDown: () => goTo(this.bars[index + 1]),
      Enter: () => this.on.write(bar),
      Delete: erase,
      Backspace: erase,
    }
    const act = keys[event.key]
    if (!act) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat && (act === erase || event.key === 'Enter')) return
    if (!bar.locked || event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'Enter') act()
  }

  private snap({ bar, side }: Drag<Bar>, time: number, enabled: boolean): number {
    let best = 7 / this.scale
    let result = time
    let guide: number | undefined
    const check = (target: number) => {
      for (const edge of side ? [time] : [time, time + bar.length]) {
        const delta = target - edge
        if (Math.abs(delta) >= best) continue
        best = Math.abs(delta)
        guide = target
        result = time + delta
      }
    }
    if (enabled) {
      check(this.on.needle())
      check(0)
      for(const seam of this.on.guides?.()??[]) check(seam)
      for (const other of this.bars) if (other.key !== bar.key) {
        check(other.at)
        check(other.at + other.length)
      }
    }
    this.place.classList.toggle('snapping', guide !== undefined)
    this.place.style.setProperty('--snap', guide === undefined ? '' : guide * this.scale + 'px')
    return result
  }

  private letGo(isDone: boolean): void {
    const { drag } = this
    this.place.classList.remove('snapping')
    this.place.style.removeProperty('--snap')
    this.drag = null
    if (drag?.isMoving) this.on.letGo(isDone)
  }
}
