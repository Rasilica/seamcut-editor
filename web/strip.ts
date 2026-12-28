// All pieces as a strip of film, with the ends of the current one to drag.
import { clock, lengthOf, placeAt, startOf, type Edit, type Piece, type Plan, type Side } from 'seamcut-timeline'
import { note, type SmallPictures } from './film.ts'
import { filmRuler } from './ruler.ts'

export interface Filmed {
  readonly pictures: SmallPictures
  /** Width divided by height. */
  readonly shape: number
  readonly length: number
}

export interface OnStrip {
  filmOf(piece: Piece): Filmed
  /** What is saved of the piece, unless it is taken out. */
  partOf(piece: Piece): Plan[number] | undefined
  /** Shows how it would be if the end of a piece were at `time`, and returns which time is possible. */
  tryEnd(index: number, side: Side, time: number): number
  /** Without a time, the end stays where it is. */
  setEnd(index: number, side: Side, time: number | null): void
  /** By a picture, or by a second. */
  nudgeEnd(index: number, side: Side, by: -1 | 1, isFar: boolean): void
  /** Called whenever it is shown anew, with the pixels for each second. */
  onShow(scale: number): void
}

/** The ends to drag are beside the strip, as wide as `.end` in the styles. */
const END = 14
const CLOSEST_PIXELS_PER_SECOND = 200
/** What is drawn beyond the edges, for when it is scrolled. */
const BEYOND = 300
const WHEEL_SPEED = 0.01
/** Near the edges of the strip, a dragged end goes on by itself: up to a quarter of what is seen in a second. */
const EDGE = 24
const EDGE_SPEED = 0.25
const DIGITS = 2
/** The table on which the film lies, as in the styles. */
const TABLE = '#c4c4c4'

interface Drag {
  readonly side: Side
  readonly index: number
  readonly pointer: number
  readonly grabbedAt: number
  x: number
  /** Seconds that the end went on by itself. */
  drift: number
  time: number
  lastFrame: number
}

const element = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E

/** Include the partial pixel at the left edge, even when several short clips share it. */
export function* visibleFilm(edit: Edit, scale: number, seen: number, width: number) {
  const first = Math.max(0, placeAt(edit, (seen - 1) / scale).index - 1)
  for (let index = first; index < edit.length; index++) {
    const start = startOf(edit, index) * scale
    if (start >= seen + width) break
    const piece = edit[index]!
    const left = Math.floor(Math.max(0, seen - start))
    const right = Math.min((piece.to - piece.from) * scale, seen + width - start)
    if (right > left) yield { index, left, width: Math.ceil(right - left) }
  }
}

export class Strip {
  private readonly on: OnStrip
  private readonly ribbon = element('ribbon')
  private readonly strip = element('strip')
  private readonly film = element('film')
  private readonly drawRuler = filmRuler(element('film-ruler'))
  private readonly ghost = element('ghost')
  private readonly position = element<HTMLInputElement>('position')
  private readonly zoom = element<HTMLInputElement>('zoom')
  private readonly ends: Readonly<Record<Side, HTMLElement>> = { from: element('from'), to: element('to') }
  private readonly shown = new Map<number, HTMLElement>()
  private readonly painted = new Map<number, HTMLCanvasElement>()
  private marked: HTMLElement | undefined
  private edit: Edit = []
  private now = 0
  private drag: Drag | null = null
  private isDrawing = false
  /** From 0, where everything is seen, to 1. */
  private closeness = 0

  constructor(on: OnStrip) {
    this.on = on
    this.zoom.oninput = () => this.zoomTo(this.zoom.valueAsNumber)
    this.ribbon.onscroll = () => this.draw()
    // Two fingers on a touchpad come as a wheel with Ctrl.
    this.ribbon.addEventListener('wheel', event => {
      if (!event.ctrlKey) return
      event.preventDefault()
      this.zoomBy(-event.deltaY * WHEEL_SPEED, event.clientX)
    }, { passive: false })
    for (const side of ['from', 'to'] as const) this.listen(side, this.ends[side])
    new ResizeObserver(() => this.show(this.edit, this.now)).observe(this.ribbon)
  }

  show(edit: Edit, now: number): void {
    this.letGo(null)
    this.edit = edit
    const { scale } = this
    this.strip.style.inlineSize = `${lengthOf(edit) * scale}px`
    this.position.max = String(lengthOf(edit))
    const ids = new Set(edit.map(({ id }) => id))
    for (const [id, box] of this.shown) if (!ids.has(id)) {
      box.remove()
      this.shown.delete(id)
    }
    for (const [index, piece] of edit.entries()) {
      const box = this.boxOf(piece)
      box.style.insetInlineStart = `${startOf(edit, index) * scale}px`
      box.style.inlineSize = `${(piece.to - piece.from) * scale}px`
      box.classList.toggle('removed', piece.isRemoved)
      if (this.film.children[index] !== box) this.film.insertBefore(box, this.film.children[index] ?? null)
    }
    this.on.onShow(scale)
    this.showTime(now)
    this.draw()
  }

  showTime(now: number): void {
    this.now = now
    this.position.value = String(now)
    this.position.setAttribute('aria-valuetext', clock(now, DIGITS))
    this.placeEnds()
    const { clientWidth, scrollLeft } = this.ribbon
    const x = this.xOf(now)
    if (x < scrollLeft || x > scrollLeft + clientWidth) this.ribbon.scrollLeft = x - clientWidth / 8
  }

  /** Marks a piece while it is pointed at elsewhere. */
  point(id: number, isPointed: boolean): void {
    this.shown.get(id)?.classList.toggle('pointed', isPointed)
  }

  /** Draws again soon, once for all that happens until then. */
  refresh(): void {
    if (this.isDrawing) return
    this.isDrawing = true
    requestAnimationFrame(() => {
      this.isDrawing = false
      this.draw()
    })
  }

  fit(): void {
    this.zoom.valueAsNumber = 0
    this.zoomTo(0)
  }

  /** A negative step zooms out. Keep the time under `clientX` or the needle still. */
  zoomBy(steps: number, clientX?: number): void {
    const range = Math.log(this.closest / this.fitting)
    if (range <= 0) return
    this.zoom.valueAsNumber += steps / range
    this.zoomTo(this.zoom.valueAsNumber, clientX)
  }

  private zoomTo(closeness: number, clientX?: number): void {
    const x = clientX === undefined ? this.xOf(this.now) - this.ribbon.scrollLeft : clientX - this.ribbon.getBoundingClientRect().left
    const time = (x + this.ribbon.scrollLeft - END) / this.scale
    this.closeness = closeness
    this.show(this.edit, this.now)
    this.ribbon.scrollLeft = this.xOf(time) - x
    this.draw()
  }

  private get current(): number {
    return placeAt(this.edit, this.now).index
  }

  private get fitting(): number {
    return Math.max(1, this.ribbon.clientWidth - 2 * END) / Math.max(1e-3, lengthOf(this.edit))
  }

  private get closest(): number {
    return Math.max(this.fitting, CLOSEST_PIXELS_PER_SECOND)
  }

  /** Pixels for each second. */
  private get scale(): number {
    return this.fitting * (this.closest / this.fitting) ** this.closeness
  }

  private xOf(time: number): number {
    return END + time * this.scale
  }

  private boxOf(piece: Piece): HTMLElement {
    const known = this.shown.get(piece.id)
    if (known) return known
    const box = document.createElement('div')
    this.shown.set(piece.id, box)
    return box
  }

  private canvasOf(piece: Piece): HTMLCanvasElement {
    const known = this.painted.get(piece.id)
    if (known) return known
    const canvas = document.createElement('canvas')
    this.boxOf(piece).append(canvas)
    this.painted.set(piece.id, canvas)
    return canvas
  }

  /** Draws the small pictures that are seen, and asks for those that are missing. */
  private draw(): void {
    const { scale } = this
    const height = this.film.clientHeight
    const seen = this.ribbon.scrollLeft - END - BEYOND
    const seenWidth = this.ribbon.clientWidth + 2 * BEYOND
    this.drawRuler(lengthOf(this.edit), scale, seen + BEYOND, this.ribbon.clientWidth)
    const missing = new Map<Filmed, number[]>()
    const distanceOf = ({ shape }: Filmed) => (height * Math.min(1, shape)) / scale
    const visible = new Set<number>()
    for (const { index, left, width } of visibleFilm(this.edit, scale, seen, seenWidth)) {
      const piece = this.edit[index]!
      visible.add(piece.id)
      const canvas = this.canvasOf(piece)
      const film = this.on.filmOf(piece)
      const seenPart = { left, width, height, scale }
      const times = drawFilm(canvas, film, piece.from, distanceOf(film), seenPart)
      const part = this.on.partOf(piece)
      if (part) drawEffects(canvas, part, piece.from, seenPart)
      const wanted = missing.get(film)
      if (wanted) wanted.push(...times)
      else missing.set(film, times)
    }
    for (const [id, canvas] of this.painted) if (!visible.has(id)) {
      canvas.width = 0
      canvas.remove()
      this.painted.delete(id)
    }
    for (const [film, times] of missing) film.pictures.read(times, distanceOf(film)).catch(note)
  }

  private placeEnds(): void {
    const { current, drag } = this
    const box = this.shown.get(this.edit[current]?.id ?? -1)
    if (box !== this.marked) {
      this.marked?.classList.remove('current')
      box?.classList.add('current')
      this.marked = box
    }
    const piece = this.edit[drag?.index ?? current]
    if (!piece) return
    const start = startOf(this.edit, drag?.index ?? current)
    const { length } = this.on.filmOf(piece)
    for (const side of ['from', 'to'] as const) {
      const end = this.ends[side]
      const time = drag?.side === side ? drag.time : piece[side]
      const x = (start + time - piece.from) * this.scale
      const least = this.ribbon.scrollLeft - (side === 'to' ? END : 0)
      const most = least + this.ribbon.clientWidth - END
      end.style.insetInlineStart = `${drag?.side === side ? Math.max(least, Math.min(most, x)) : x}px`
      end.classList.toggle('removed', piece.isRemoved)
      end.setAttribute('aria-valuemax', length.toFixed(3))
      end.setAttribute('aria-valuenow', time.toFixed(3))
      end.setAttribute('aria-valuetext', clock(time, DIGITS))
    }
    this.ghost.hidden = !drag
    if (!drag) return
    const [a, b] = [piece[drag.side], drag.time].map(time => (start + time - piece.from) * this.scale) as [number, number]
    this.ghost.style.insetInlineStart = `${Math.min(a, b)}px`
    this.ghost.style.inlineSize = `${Math.abs(b - a)}px`
    this.ghost.classList.toggle('longer', drag.side === 'from' ? b < a : b > a)
  }

  private listen(side: Side, end: HTMLElement): void {
    end.onpointerdown = event => {
      const index = this.current
      const piece = this.edit[index]
      if (event.button !== 0 || this.drag || !piece) return
      end.setPointerCapture(event.pointerId)
      this.drag = { side, index, pointer: event.pointerId, grabbedAt: event.clientX, x: event.clientX, drift: 0, time: piece[side], lastFrame: performance.now() }
      requestAnimationFrame(this.pull)
    }
    end.onpointermove = event => { if (this.drag?.pointer === event.pointerId) this.drag.x = event.clientX }
    end.onpointerup = event => { if (this.drag?.pointer === event.pointerId) this.letGo(this.drag.time) }
    end.onlostpointercapture = () => this.letGo(null)
    end.onkeydown = event => {
      if (event.key === 'Escape') return this.letGo(null)
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : null
      if (!by || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      this.on.nudgeEnd(this.current, side, by, event.shiftKey)
    }
  }

  /** Follows the pointer once for every picture of the screen. */
  private readonly pull = (frame: number): void => {
    const { drag } = this
    const piece = drag && this.edit[drag.index]
    if (!drag || !piece) return
    const { left, right } = this.ribbon.getBoundingClientRect()
    const beyond = Math.max(0, drag.x - right + EDGE) - Math.max(0, left + EDGE - drag.x)
    const seconds = Math.max(0, frame - drag.lastFrame) / 1000
    const isPulling = Math.abs(drag.x - drag.grabbedAt) > EDGE
    const drift = drag.drift + (isPulling ? Math.max(-1, Math.min(1, beyond / EDGE)) * seconds * EDGE_SPEED * (this.ribbon.clientWidth / this.scale) : 0)
    drag.lastFrame = frame
    const wanted = piece[drag.side] + (drag.x - drag.grabbedAt) / this.scale + drift
    const time = this.on.tryEnd(drag.index, drag.side, wanted)
    if (time === wanted) drag.drift = drift
    if (time !== drag.time) {
      drag.time = time
      this.placeEnds()
    }
    requestAnimationFrame(this.pull)
  }

  private letGo(time: number | null): void {
    const { drag } = this
    if (!drag) return
    this.drag = null
    this.placeEnds()
    this.on.setEnd(drag.index, drag.side, time === this.edit[drag.index]?.[drag.side] ? null : time)
  }
}

interface Seen {
  readonly left: number
  readonly width: number
  readonly height: number
  readonly scale: number
}

/** Draws one small picture after the other and returns for which times. Wide ones lose their sides, as more pictures say better what is where. */
function drawFilm(canvas: HTMLCanvasElement, { pictures, shape, length }: Filmed, from: number, distance: number, { left, width, height, scale }: Seen): number[] {
  canvas.width = Math.round(width * devicePixelRatio)
  canvas.height = Math.round(height * devicePixelRatio)
  canvas.style.insetInlineStart = `${left}px`
  canvas.style.inlineSize = `${width}px`
  const pen = canvas.getContext('2d')!
  pen.scale(devicePixelRatio, devicePixelRatio)
  const slot = height * Math.min(1, shape)
  const first = Math.floor((from + left / scale) / distance)
  const count = Math.ceil((from + (left + width) / scale) / distance) - first
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const time = Math.min(length, (first + i + 0.5) * distance)
    const picture = pictures.at(time, distance)
    if (picture) {
      const seen = Math.min(picture.width, (picture.height * slot) / height)
      pen.drawImage(picture, (picture.width - seen) / 2, 0, seen, picture.height, ((first + i) * distance - from) * scale - left, 0, slot + 0.5, height)
    }
    return time
  })
}

/** Film that blends is cut askew, so that both pieces would fit together. Film that fades gets dark. */
function drawEffects(canvas: HTMLCanvasElement, part: Plan[number], from: number, { left, height, scale }: Seen): void {
  const pen = canvas.getContext('2d')!
  const ends = [
    { time: part.from, length: part.pictureIn, isBlack: part.fadeIn > 0, direction: 1 },
    { time: part.to, length: part.pictureOut, isBlack: part.fadeOut > 0, direction: -1 },
  ]
  for (const { time, length, isBlack, direction } of ends) {
    if (!length) continue
    const end = (time - from) * scale - left
    const inside = end + direction * length * scale
    if (isBlack) {
      const shade = pen.createLinearGradient(end, 0, inside, 0)
      shade.addColorStop(0, '#000')
      shade.addColorStop(1, 'transparent')
      pen.fillStyle = shade
      pen.fillRect(Math.min(end, inside), 0, Math.abs(inside - end), height)
      continue
    }
    const [far, near] = direction > 0 ? [height, 0] : [0, height]
    pen.fillStyle = TABLE
    pen.beginPath()
    pen.moveTo(end, near)
    pen.lineTo(end, far)
    pen.lineTo(inside, far)
    pen.fill()
  }
}
