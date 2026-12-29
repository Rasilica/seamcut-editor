import { neutral } from './master.ts'

let settings = neutral
let node: AudioWorkletNode | undefined
let pending: Promise<AudioWorkletNode> | undefined
let context: AudioContext | undefined

export function previewMaster(next: typeof neutral) {
  if (next.volume === settings.volume && next.pan === settings.pan && next.limiter === settings.limiter) return
  settings = next
  node?.port.postMessage(next)
}

export function previewContext() {
  return context ??= new AudioContext()
}

async function connect(ctx: AudioContext) {
  await ctx.audioWorklet.addModule(new URL('./master-worklet.js', import.meta.url))
  const mix = new AudioWorkletNode(ctx, 'preview-mix', {
    channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2], processorOptions: settings,
  })
  const meters = document.querySelectorAll<HTMLMeterElement>('#master-peaks meter')
  mix.port.onmessage = ({data}: MessageEvent<number[]>) => {
    meters.forEach((meter,i) => {
      const db = Math.max(-60, Math.round(20 * Math.log10(data[i]!)))
      if (meter.value !== db) meter.value = db
    })
  }
  mix.connect(ctx.destination)
  node = mix
  return mix
}

export function previewOutput(ctx: AudioContext) {
  // Older browsers and insecure HTTP retain the original per-clip preview.
  if (!ctx.audioWorklet) return ctx.destination
  return pending ??= connect(ctx).catch(error => {
    pending = undefined
    throw error
  })
}
