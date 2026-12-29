// Bundle for a local browser QA page. No playback, uploads or persistent media.
import { audioTiming } from './audio-timing.mjs'
import { cut, open } from 'seamcut'
import { AudioSampleSink, VideoSampleSink } from 'mediabunny'

export async function checkCut(file) {
  const source = await open(file)
  let duration, cutStart, audioBounds
  try {
    const origin = Math.max(0, await source.video.getFirstTimestamp())
    duration = await source.video.computeDuration() - origin
    cutStart = origin + duration * .05
    audioBounds = await Promise.all(source.audio.map(async track => [
      Math.max(0, await track.getFirstTimestamp() - cutStart),
      await track.computeDuration() - cutStart,
    ]))
  } finally { source.input.dispose() }
  if (!(duration > 0 && Number.isFinite(duration))) throw Error('Invalid source duration')
  const started = performance.now()
  const { file: output, copied, encoded } = await cut(file, [[cutStart, cutStart + duration * .9]])
  const cutMs = Math.round(performance.now() - started)
  const result = await open(output)
  try {
    let frames = 0, end = 0, longest = 0
    for await (const frame of new VideoSampleSink(result.video).samples()) {
      frames++
      end = frame.timestamp + frame.duration
      longest = Math.max(longest, frame.duration)
      frame.close()
    }
    if (!frames || frames !== copied + encoded) throw Error('Decoded ' + frames + ' of ' + (copied + encoded))
    if (!Number.isFinite(end) || Math.abs(end - duration * .9) > Math.max(.05, 2 * longest))
      throw Error('Unexpected end ' + end + ', expected ' + duration * .9)
    if (audioBounds.length !== result.audio.length) throw Error('Audio track count changed')
    const timing = []
    for (const [i, track] of result.audio.entries())
      timing.push(await audioTiming(new AudioSampleSink(track).samples(), end, ...audioBounds[i]))
    return { cutMs, bytes: output.size, duration, end, frames, copied, encoded, audio: result.audio.length, timing }
  } finally { result.input.dispose() }
}
