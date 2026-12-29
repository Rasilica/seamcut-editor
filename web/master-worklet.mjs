import {tone} from './tone.ts'
import { masterBus } from './master.ts'

class PreviewMix extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.track = options.processorOptions?.track
    if(this.track){
      const set = eq => { this.mix = eq ? tone(eq,sampleRate,2) : block=>block }
      set(options.processorOptions.eq)
      this.port.onmessage = ({data})=>{if(data==='close') this.closed=true; else set(data)}
    } else {
    this.mix = masterBus(options.processorOptions, sampleRate, 2)
    this.port.onmessage = ({data}) => { this.mix = masterBus(data, sampleRate, 2) }
    }
    this.block = new Float32Array(256)
    this.frames = this.left = this.right = 0
  }

  process([input], [[left, right]]) {
    if(this.closed) return false
    const n = left.length
    if (this.block.length !== n * 2) this.block = new Float32Array(n * 2)
    const block = this.block
    for (let i = 0; i < n; i++) {
      block[i*2] = input[0]?.[i] ?? 0
      block[i*2+1] = input[1]?.[i] ?? block[i*2]
    }
    this.mix(block)
    for (let i = 0; i < n; i++) {
      left[i] = block[i*2]
      right[i] = block[i*2+1]
      this.left = Math.max(this.left, Math.abs(left[i]))
      this.right = Math.max(this.right, Math.abs(right[i]))
    }
    this.frames += n
    if (this.frames >= sampleRate / 20) {
      if(!this.track) this.port.postMessage([this.left, this.right])
      this.frames = this.left = this.right = 0
    }
    return true
  }
}
registerProcessor('preview-mix', PreviewMix)
