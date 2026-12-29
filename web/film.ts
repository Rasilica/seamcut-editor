import {touchPictures, trimPictures} from './thumbnail-cache.ts'
// What the page shows of a video besides playing it: single pictures, small ones and the sound.
import { CanvasSink, EncodedPacketSink, InputDisposedError, type InputVideoTrack } from 'mediabunny'
import { previewPictures } from './stage.ts'

const SAME = 0.0005

let leaving = false
let interrupted = false

export function beforeLeave(refresh: () => void): void {
  leaving = true
  requestAnimationFrame(() => {
    leaving = false
    if (interrupted) refresh()
    interrupted = false
  })
}

/** Cutting works without small pictures and without the sound being drawn, so what goes wrong is only noted. */
export function note(error: unknown): void {
  if (leaving && error instanceof DOMException && error.name === 'NotReadableError') {
    interrupted = true
    return
  }
  if (!(error instanceof InputDisposedError)) console.error(error) // The video was closed meanwhile.
}

export interface Picture {
  /** When it is shown, in seconds. */
  readonly timestamp: number
  readonly duration: number
}

export class Pictures {
  private readonly sink: EncodedPacketSink

  constructor(track: InputVideoTrack) {
    this.sink = new EncodedPacketSink(track)
  }

  /** The picture that is shown at `time`, or the nearest one. */
  async at(time: number): Promise<Picture> {
    const picture = (await this.sink.getPacket(time + SAME, { metadataOnly: true })) ?? (await this.sink.getFirstPacket({ metadataOnly: true }))
    if (!picture) throw new Error('The video has no pictures.')
    return picture
  }
}

/** The coarsest distance between small pictures is the length of the video divided by this. */
const FEWEST = 32
const HEIGHT = 128
const LEAST_DISTANCE = 0.05
const AT_ONCE = 8

/**
 * Small pictures of a video, at distances that halve from level to level. They are made only for the
 * times that are looked at.
 */
export class SmallPictures {
  private readonly track: InputVideoTrack
  private readonly length: number
  private readonly packets: EncodedPacketSink
  private readonly sink: CanvasSink
  private readonly onMade: () => void
  /** Null where the video has none. */
  private readonly made = new Map<string, HTMLCanvasElement | OffscreenCanvas | null>()
  private visible = new Set<string>()
  private wanted: Wanted[] = []
  private isReading = false
  private readonly lifetime = new AbortController()
  private readonly previewFile?: File

  constructor(track: InputVideoTrack, length: number, onMade: () => void, previewFile?: File) {
    this.previewFile = previewFile
    this.track = track
    this.length = length
    this.packets = new EncodedPacketSink(track)
    this.sink = new CanvasSink(track, { height: HEIGHT })
    this.onMade = onMade
  }

  close(): void {
    this.lifetime.abort()
    this.wanted = []
    for (const canvas of this.made.values()) if (canvas) canvas.width = 0
    this.made.clear()
    this.visible.clear()
  }

  /** The best one there is so far for a time, where one every `distance` seconds is needed. */
  at(time: number, distance: number): HTMLCanvasElement | OffscreenCanvas | null {
    for (let level = this.levelFor(distance); level >= 0; level--) {
      const picture = this.made.get(this.wish(level, time).key)
      if (picture) return picture
    }
    return null
  }

  /** Makes what is missing for these times. A later call takes the place of an earlier one. */
  async read(times: readonly number[], distance: number): Promise<void> {
    const level = this.levelFor(distance)
    const wishes = new Map(times.map(time => this.wish(level, time)).map(wish => [wish.key, wish]))
    this.visible = new Set(wishes.keys())
    touchPictures(this.made, this.visible)
    this.wanted = [...wishes.values()].filter(({ key }) => !this.made.has(key)).sort((a, b) => a.time - b.time)
    if (this.isReading || !this.wanted.length || this.lifetime.signal.aborted) return
    this.isReading = true
    try {
      // Firefox plays HEVC, but shows no single pictures of it.
      if (!(await this.track.canDecode())) return
      while (this.wanted.length) await this.make(this.wanted.splice(0, AT_ONCE))
    } finally {
      this.isReading = false
    }
  }

  private async make(wishes: readonly Wanted[]): Promise<void> {
    // In a long video the complete picture before is as good, and much quicker to get.
    const times = await Promise.all(wishes.map(async ({ time, distance }) => {
      const start = await this.packets.getKeyPacket(time, { metadataOnly: true })
      return start && time - start.timestamp < distance ? start.timestamp : time
    }))
    const { signal } = this.lifetime
    const previews = this.previewFile && await previewPictures(this.previewFile, times, HEIGHT, signal)
    if (signal.aborted) return
    if (previews) previews.forEach((picture, i) => this.made.set(wishes[i]!.key, picture))
    else {
      let i = 0
      for await (const picture of this.sink.canvasesAtTimestamps(times)) {
        if (signal.aborted) return
        this.made.set(wishes[i++]!.key, picture?.canvas ?? null)
      }
    }
    trimPictures(this.made, this.visible)
    this.onMade()
  }

  private levelFor(distance: number): number {
    return Math.max(0, Math.ceil(Math.log2(this.length / FEWEST / Math.max(LEAST_DISTANCE, distance))))
  }

  private wish(level: number, time: number): Wanted {
    const distance = this.length / FEWEST / 2 ** level
    const index = Math.floor(time / distance)
    return { key: `${level}/${index}`, time: (index + 0.5) * distance, distance }
  }
}

interface Wanted {
  readonly key: string
  readonly time: number
  readonly distance: number
}

export { Loudness } from './loudness.ts'
