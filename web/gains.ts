// Makes players louder or quieter while they play. Phones do not let a page set the volume of a video.

/** Seconds in which a new loudness is mostly there. At once, it would crackle. */
const SOFTLY = 0.01
const SAME = 0.001

export class Gains {
  private context: AudioContext | null = null
  private muted = true
  private readonly gains = new Map<HTMLMediaElement, GainNode>()
  private readonly levels = new Map<HTMLMediaElement, number>()

  /** Has to be called while a click or a key is handled. Until the browser agrees, the videos stay as loud as they are. */
  async open(videos: readonly HTMLMediaElement[]): Promise<void> {
    const context = this.context ??= new AudioContext()
    if (context.state !== 'running') await context.resume()
    for (const video of videos) {
      if (this.gains.has(video)) continue
      const gain = context.createGain()
      gain.gain.value = this.levels.get(video) ?? 1
      context.createMediaElementSource(video).connect(gain)
      if (!this.muted) gain.connect(context.destination)
      this.gains.set(video, gain)
    }
  }

  forget(player: HTMLMediaElement): void {
    this.gains.get(player)?.disconnect()
    this.gains.delete(player)
    this.levels.delete(player)
  }

  mute(muted: boolean): void {
    if (this.muted === muted) return
    this.muted = muted
    for (const gain of this.gains.values()) {
      if (muted) gain.disconnect()
      else gain.connect(gain.context.destination)
    }
  }

  set(video: HTMLMediaElement, level: number): void {
    if (Math.abs(level - (this.levels.get(video) ?? 1)) < SAME) return
    this.levels.set(video, level)
    this.gains.get(video)?.gain.setTargetAtTime(level, this.context!.currentTime, SOFTLY)
  }
}
