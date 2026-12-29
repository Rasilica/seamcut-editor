import {touchPictures, trimPictures} from './thumbnail-cache.ts'
// What the page shows of a video besides playing it: single pictures, small ones and the sound.
import { AudioBufferSink, CanvasSink, EncodedPacketSink, InputDisposedError, type InputAudioTrack, type InputVideoTrack } from 'mediabunny'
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

const VALUES_PER_SECOND = 100
const BLOCK_SECONDS = 5
const SEEK_SETTLE_MS = 250

/** How loud the sound is. It is read in blocks, and only around the times that are looked at. */
export class Loudness {
  unavailable = false
  private readonly sink: AudioBufferSink
  private readonly onRead: () => void
  private readonly blocks = new Map<number, Float32Array>()
  private wanted: number[] = []
  private isReading = false
  private first: number | undefined
  private resumeAt = 0

  constructor(track: InputAudioTrack, onRead: () => void) {
    this.sink = new AudioBufferSink(track)
    this.onRead = onRead
  }

  /** From 0 to 1. */
  at(time: number): number {
    const block = this.blocks.get(Math.floor(time / BLOCK_SECONDS))
    return block?.[Math.floor((time % BLOCK_SECONDS) * VALUES_PER_SECOND)] ?? 0
  }

  /** Reads what is missing between these times. A later call takes the place of an earlier one. */
  async read(stretches: readonly (readonly [from: number, to: number])[]): Promise<void> {
    if (this.unavailable) return
    const blocks = stretches.flatMap(([from, to]) => {
      const first = Math.max(0, Math.floor(from / BLOCK_SECONDS))
      return Array.from({ length: Math.max(0, Math.floor(to / BLOCK_SECONDS) - first + 1) }, (_, i) => first + i)
    })
    // Let a distant seek settle before opening another decoder. Adjacent blocks keep up with playback.
    const first = blocks[0]
    if (first !== undefined && this.first !== undefined && Math.abs(first - this.first) > 1) {
      this.resumeAt = performance.now() + SEEK_SETTLE_MS
    }
    this.first = first
    this.wanted = [...new Set(blocks)].filter(block => !this.blocks.has(block))
    if (this.isReading) return
    this.isReading = true
    try {
      while (this.wanted.length) {
        const wait = this.resumeAt - performance.now()
        if (wait > 0) {
          await new Promise(resolve => setTimeout(resolve, wait))
          continue
        }
        const block = this.wanted.shift()!
        if (this.blocks.has(block)) continue
        this.blocks.set(block, await this.readBlock(block * BLOCK_SECONDS))
        this.onRead()
      }
    } catch (error) {
      // Firefox may accept HE-AAC in canDecode() but reject it when decoding starts.
      if (!(error instanceof DOMException && error.name === 'EncodingError')) throw error
      this.unavailable = true
      console.warn('Waveform unavailable', error)
      this.onRead()
    } finally {
      this.isReading = false
    }
  }

  private async readBlock(start: number): Promise<Float32Array> {
    const values = new Float32Array(BLOCK_SECONDS * VALUES_PER_SECOND)
    for await (const { buffer, timestamp } of this.sink.buffers(start, start + BLOCK_SECONDS)) {
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) {
        const at = Math.floor((timestamp - start + i / buffer.sampleRate) * VALUES_PER_SECOND)
        if (at >= 0 && at < values.length) values[at] = Math.max(values[at]!, Math.abs(samples[i]!))
      }
    }
    return values
  }
}
