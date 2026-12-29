import type {EQ} from './tone.ts'
import { previewContext, previewOutput } from './live-mix.ts'
// Makes players louder or quieter while they play. Phones do not let a page set the volume of a video.

/** Seconds in which a new loudness is mostly there. At once, it would crackle. */
const SOFTLY = 0.01
const SAME = 0.001

export class Gains {
  private initial?:EQ
  all(eq?:EQ){
    this.initial=eq
    for(const video of this.gains.keys()) this.tone(video,eq)
  }
  private readonly filters = new Map<HTMLMediaElement, AudioWorkletNode>()
  private readonly settings = new Map<HTMLMediaElement, EQ | undefined>()
  tone(video:HTMLMediaElement, eq?:EQ) {
    if(this.settings.get(video)===eq) return
    this.settings.set(video,eq)
    this.filters.get(video)?.port.postMessage(eq)
  }
  private connect(video:HTMLMediaElement,gain:GainNode){
    if(!this.output) return
    if(!gain.context.audioWorklet) return void gain.connect(this.output)
    let filter=this.filters.get(video)
    if(!filter){
      filter=new AudioWorkletNode(gain.context,'preview-mix',{outputChannelCount:[2],processorOptions:{track:true,eq:this.settings.get(video)}})
      filter.connect(this.output)
      this.filters.set(video,filter)
    }
    gain.connect(filter)
  }
  private output?: AudioNode
  private muted = true
  private readonly gains = new Map<HTMLMediaElement, GainNode>()
  private readonly levels = new Map<HTMLMediaElement, number>()

  /** Has to be called while a click or a key is handled. Until the browser agrees, the videos stay as loud as they are. */
  async open(videos: readonly HTMLMediaElement[]): Promise<void> {
    const context = previewContext()
    for (const video of videos) {
      if (this.gains.has(video)) continue
      if(this.initial) this.tone(video,this.initial)
      const gain = context.createGain()
      gain.gain.value = this.levels.get(video) ?? 1
      context.createMediaElementSource(video).connect(gain)
      if (!this.muted) this.connect(video,gain)
      this.gains.set(video, gain)
    }
    const [output] = await Promise.all([previewOutput(context), context.state === 'running' ? undefined : context.resume()])
    if (this.output) return
    this.output = output
    if (!this.muted) for (const [video,gain] of this.gains) this.connect(video,gain)
  }

  forget(player: HTMLMediaElement): void {
    this.gains.get(player)?.disconnect()
    this.filters.get(player)?.port.postMessage('close')
    this.filters.get(player)?.disconnect()
    this.filters.delete(player)
    this.settings.delete(player)
    this.gains.delete(player)
    this.levels.delete(player)
  }

  mute(muted: boolean): void {
    if (this.muted === muted) return
    this.muted = muted
    for (const [video,gain] of this.gains) {
      if (muted) gain.disconnect()
      else this.connect(video,gain)
    }
  }

  set(video: HTMLMediaElement, level: number): void {
    if (Math.abs(level - (this.levels.get(video) ?? 1)) < SAME) return
    this.levels.set(video, level)
    this.gains.get(video)?.gain.setTargetAtTime(level, previewContext().currentTime, SOFTLY)
  }
}
