// Shows the words over the video as they will be drawn into it.
import { drawCaptions, type Caption } from 'seamcut/editor'

export interface Layer {
  readonly captions: readonly Caption[]
  readonly level: number
}

export class Overlay {
  private readonly canvas = document.createElement('canvas')
  private layers: readonly Layer[] = []
  private drawn = ''
  private ratio = 0

  /** `place` has the shape of the new video. */
  constructor(place: HTMLElement) {
    this.canvas.setAttribute('aria-hidden', 'true')
    place.append(this.canvas)
    new ResizeObserver(() => { this.ratio = 0; this.show(this.layers) }).observe(this.canvas)
  }

  show(layers: readonly Layer[]): void {
    // Most frames carry the same immutable words. Animated captions may have new objects.
    if (this.ratio === devicePixelRatio && layers.length === this.layers.length &&
        layers.every(({ level, captions }, i) => {
          const last = this.layers[i]!
          return level === last.level && captions.length === last.captions.length && captions.every((word, j) => word === last.captions[j])
        })) return
    const [width, height] = [this.canvas.clientWidth, this.canvas.clientHeight].map(size => Math.round(size * devicePixelRatio)) as [number, number]
    this.ratio = devicePixelRatio
    this.layers = layers
    const key = JSON.stringify([width, height, layers.filter(({ captions }) => captions.length)])
    if (key === this.drawn) return
    this.drawn = key
    const resized = width !== this.canvas.width || height !== this.canvas.height
    if (resized) Object.assign(this.canvas, { width, height })
    const pen = this.canvas.getContext('2d')!
    if (!resized) pen.clearRect(0, 0, width, height)
    for (const { captions, level } of layers) drawCaptions(pen, width, height, captions, level)
  }
}
