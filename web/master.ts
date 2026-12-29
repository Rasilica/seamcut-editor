export const neutral = { volume: 1, pan: 0, limiter: false }
type Master = typeof neutral

export function masterActive(value: Master = neutral): boolean {
  if (!value || Object.keys(value).length !== 3 ||
      !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 2 ||
      !Number.isFinite(value.pan) || Math.abs(value.pan) > 1 || typeof value.limiter !== 'boolean') {
    throw new RangeError('Invalid master settings')
  }
  return value.volume !== 1 || value.pan !== 0 || value.limiter
}

// Linked sample peaks before encoding. Preserve gain reduction between PCM blocks.
export function masterBus(settings: Master = neutral, rate: number, channels: number) {
  const { volume, pan, limiter } = settings
  const amount = channels === 2 ? Math.abs(pan) : 0
  const far = pan > 0 ? 0 : 1
  const ceiling = 10 ** (-1 / 20)
  const release = 1 - Math.exp(-1 / (.08 * rate))
  let gain = 1
  return (block: Float32Array) => {
    for (let i = 0; i < block.length; i += channels) {
      if (amount) {
        const moved = block[i + far]! * amount
        block[i + far] = block[i + far]! - moved
        block[i + 1 - far] = block[i + 1 - far]! + moved
      }
      if (limiter) {
        let peak = 0
        for (let j = i; j < i + channels; j++) peak = Math.max(peak, Math.abs(block[j]!) * volume)
        gain = Math.min(gain + (1 - gain) * release, peak > ceiling ? ceiling / peak : 1)
      }
      for (let j = i; j < i + channels; j++) block[j] = Math.max(-1, Math.min(1, block[j]! * volume * gain))
    }
    return block
  }
}
