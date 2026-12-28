import { soundLevel } from 'seamcut/editor'
import { partOf, placeAt, startOf, type Edit, type Piece, type Plan } from 'seamcut-timeline'
import { note, type Loudness } from './film.ts'

const PIXELS_PER_SECOND = 60
const INK = '#a1ded6'
const FAINT = '#75818a'
const MARK = '#ff5968'
const MARGIN = 16

/** The sound close up around one moment, with the cuts. It can be dragged to go to another moment. */
export class Wave {
  private readonly canvas: HTMLCanvasElement
  private readonly loudnessOf: (piece: Piece) => Loudness | null
  private grabbed: { pointer: number; x: number; time: number } | null = null
  private now = 0

  constructor(canvas: HTMLCanvasElement, loudnessOf: (piece: Piece) => Loudness | null, goTo: (time: number) => void) {
    this.canvas = canvas
    this.loudnessOf = loudnessOf
    canvas.onpointerdown = event => {
      canvas.setPointerCapture(event.pointerId)
      this.grabbed = { pointer: event.pointerId, x: event.clientX, time: this.now }
      goTo(this.now)
    }
    canvas.onpointermove = event => {
      if (this.grabbed?.pointer === event.pointerId) goTo(this.grabbed.time - (event.clientX - this.grabbed.x) / PIXELS_PER_SECOND)
    }
    canvas.onlostpointercapture = () => { this.grabbed = null }
  }

  draw(edit: Edit, plan: Plan, now: number): void {
    this.now = now
    const { canvas } = this
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width) return
    if (canvas.width !== Math.round(width * devicePixelRatio)) {
      canvas.width = Math.round(width * devicePixelRatio)
      canvas.height = Math.round(height * devicePixelRatio)
    }
    const pen = canvas.getContext('2d')!
    pen.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    pen.clearRect(0, 0, width, height)
    const wanted = new Map<Loudness, [number, number][]>()
    const firstVisible = placeAt(edit, now - width / (2 * PIXELS_PER_SECOND)).index
    for (let index = Math.max(0, firstVisible - 1); index < edit.length; index++) {
      const piece = edit[index]!
      const left = (startOf(edit, index) - now) * PIXELS_PER_SECOND + width / 2
      if (left > width) break
      const right = left + (piece.to - piece.from) * PIXELS_PER_SECOND
      if (right < 0) continue
      const loudness = this.loudnessOf(piece)
      const part = partOf(plan, piece)
      const [first, end] = [Math.max(0, Math.ceil(left)), Math.min(width, right)]
      const timeAt = (x: number) => piece.from + (x - left) / PIXELS_PER_SECOND
      pen.fillStyle = piece.isRemoved ? FAINT : INK
      for (let x = first; x < end; x++) {
        const level = part ? soundLevel(part, timeAt(x) - part.from) : 1
        const size = Math.max(1, Math.sqrt(Math.min(1, (loudness?.at(timeAt(x)) ?? 0) * level)) * (height - MARGIN))
        pen.fillRect(x, (height - size) / 2, 1, size)
      }
      pen.fillStyle = MARK
      if (index > 0) pen.fillRect(left - 1, 0, 2, height)
      if (loudness) wanted.set(loudness, [...(wanted.get(loudness) ?? []), [timeAt(first), timeAt(end)]])
    }
    for (const [loudness, stretches] of wanted) loudness.read(stretches).catch(note)
  }
}
