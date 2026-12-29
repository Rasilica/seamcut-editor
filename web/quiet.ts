import { cutAt, toggle, type Edit } from 'seamcut-timeline'

type Gap = readonly [from: number, to: number]
interface Block {
  timestamp: number
  buffer: Pick<AudioBuffer, 'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'>
}

// Use one channel only when opposite polarity nearly cancels the stereo mix.
function speechChannels(channels:Float32Array[],start:number,end:number) {
  if(channels.length!==2)return channels
  const left=channels[0]!, right=channels[1]!
  let energy=0, mixed=0
  for(let i=start;i<end;i++){
    const l=left[i]!, r=right[i]!
    energy+=l*l+r*r
    mixed+=(l+r)**2
  }
  return mixed<energy*.02?[left]:channels
}

/** Mono, 16 kHz. Keep packet gaps at their original offsets. */
export async function speechPCM(blocks: AsyncIterable<Block> | readonly Block[], from:number, to:number, signal:AbortSignal) {
  if (!(to > from && to-from <= 600)) throw Error('Invalid speech duration')
  const pcm = new Int16Array(Math.floor((to-from)*16000))
  for await (const {timestamp,buffer} of blocks) {
    signal.throwIfAborted()
    const {sampleRate,length,numberOfChannels} = buffer
    const channels = Array.from({length:numberOfChannels},(_,i)=>buffer.getChannelData(i))
    const start = Math.max(0,Math.ceil((from-timestamp)*sampleRate))
    const end = Math.min(length,Math.ceil((to-timestamp)*sampleRate))
    const inputs=speechChannels(channels,start,end)
    const offset = (timestamp-from)*16000
    for (let i=Math.max(0,Math.ceil(offset)); i<pcm.length; i++) {
      const a = Math.max(start,Math.floor((i-offset)*sampleRate/16000))
      if (a>=end) break
      const b = Math.min(end,Math.max(a+1,Math.floor((i+1-offset)*sampleRate/16000)))
      let sum = 0
      for (const channel of inputs) for (let j=a;j<b;j++) sum += channel[j]!
      const mean = sum/((b-a)*inputs.length)
      pcm[i] = Math.round(Math.max(-1,Math.min(1,mean))*32767)
    }
  }
  return pcm
}

const PEAK = 0.005
const MINIMUM = 1
const KEEP = 0.15

/** Only quiet samples between known sounds count. A missing packet is not silence. */
export async function gaps(blocks: AsyncIterable<Block> | readonly Block[], from: number, to: number, minimum=MINIMUM, keep=KEEP): Promise<Gap[]> {
  const found: Gap[] = []
  let afterSound: number | undefined
  let end = from
  for await (const { timestamp, buffer } of blocks) {
    const { sampleRate, length, numberOfChannels } = buffer
    const channels = Array.from({ length: numberOfChannels }, (_, i) => buffer.getChannelData(i))
    if (Math.abs(timestamp - end) > 1 / sampleRate) afterSound = undefined
    end = timestamp + length / sampleRate
    const start = Math.max(0, Math.ceil((from - timestamp) * sampleRate))
    const limit = Math.min(length, Math.ceil((to - timestamp) * sampleRate))
    for (let i = start; i < limit; i++) {
      let peak = 0
      for (const samples of channels) peak = Math.max(peak, Math.abs(samples[i]!))
      if (peak < PEAK) continue
      if (!Number.isFinite(peak)) {
        afterSound = undefined
        continue
      }
      const time = timestamp + i / sampleRate
      if (afterSound !== undefined && time - afterSound >= minimum - 1e-8) {
        found.push([afterSound + keep, time - keep])
      }
      afterSound = timestamp + (i + 1) / sampleRate
    }
  }
  return found
}

/** Work backwards so that each split is still in the original piece. */
export function removeGaps(edit: Edit, index: number, regions: readonly Gap[]): Edit {
  return regions.reduceRight((next, [from, to]) => {
    const right = cutAt(next, index, to)
    const left = cutAt(right, index, from)
    return right === next || left === right ? next : toggle(left, index + 1)
  }, edit)
}
