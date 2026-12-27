import { cutAt, toggle, type Edit } from 'seamcut-timeline'

type Gap = readonly [from: number, to: number]
interface Block {
  timestamp: number
  buffer: Pick<AudioBuffer, 'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'>
}

const PEAK = 0.005
const MINIMUM = 1
const KEEP = 0.15

/** Only quiet samples between known sounds count. A missing packet is not silence. */
export async function gaps(blocks: AsyncIterable<Block> | readonly Block[], from: number, to: number): Promise<Gap[]> {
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
      if (afterSound !== undefined && time - afterSound >= MINIMUM - 1e-8) {
        found.push([afterSound + KEEP, time - KEEP])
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
