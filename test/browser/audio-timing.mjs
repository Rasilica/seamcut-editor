// Timing only. A late start or short track may already exist in the source.
export async function audioTiming(samples, videoEnd, expectedStart = 0, expectedEnd = videoEnd) {
  let start, end, gap = 0
  for await (const sample of samples) {
    const { timestamp, duration } = sample
    sample.close()
    if (!Number.isFinite(timestamp) || !Number.isFinite(duration) || duration <= 0)
      throw Error('Invalid audio timing')
    start ??= timestamp
    if (end !== undefined) gap = Math.max(gap, timestamp - end)
    end = timestamp + duration
  }
  if (start === undefined) throw Error('Empty audio')
  const startMs = Math.round(start * 1000)
  const endDeltaMs = Math.round((end - videoEnd) * 1000)
  const gapMs = Math.round(gap * 1000)
  const startErrorMs = Math.round((start - expectedStart) * 1000)
  const endErrorMs = Math.round((end - Math.min(videoEnd, expectedEnd)) * 1000)
  const warning = !Number.isFinite(startErrorMs + endErrorMs)
    || Math.max(Math.abs(startErrorMs), Math.abs(endErrorMs), gapMs) > 50
  return { startMs, endDeltaMs, gapMs, startErrorMs, endErrorMs, warning }
}
