import { AudioBufferSink, type InputAudioTrack } from 'mediabunny'

const VALUES_PER_SECOND = 100
const BLOCK_SECONDS = 5
const WAVE_BLOCKS = 120 // Ten minutes of samples per source, plus any wider visible range.
const SEEK_SETTLE_MS = 250

/** How loud the sound is. It is read in blocks, and only around the times that are looked at. */
export class Loudness {
  unavailable = false
  private readonly sink: AudioBufferSink
  private readonly onRead: () => void
  private readonly blocks = new Map<number, Float32Array>()
  private visible = new Set<number>()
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
    this.visible = new Set(blocks)
    this.trim()
    this.wanted = [...this.visible].filter(block => !this.blocks.has(block))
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
        this.trim()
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

  private trim(): void {
    if (this.blocks.size <= WAVE_BLOCKS) return
    for (const key of this.blocks.keys()) {
      if (!this.visible.has(key)) this.blocks.delete(key)
      if (this.blocks.size <= WAVE_BLOCKS) break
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
