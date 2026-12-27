import {
  AudioSample, AudioSampleSink, AudioSampleSource, BufferTarget, Mp4OutputFormat, Output, QUALITY_HIGH,
  StreamTarget, VideoSample, VideoSampleSink, VideoSampleSource, type InputAudioTrack, type InputVideoTrack,
} from 'mediabunny'
import { CannotCut, open } from 'seamcut'
import { writeTo } from 'seamcut/editor'
import { durationOf, held, rateOf, reverseChannels, type Step } from './retime.ts'

// Decode short windows forward. Keep only a bounded tail, then continue before its first frame.
async function* backwards(sink: VideoSampleSink, { from, to }: Step, pixels: number) {
  const limit = Math.max(2, Math.min(24, Math.floor(64 * 2 ** 20 / (4 * pixels))))
  let end = to
  let span = limit / 30
  while (end > from + 1e-6) {
    const begin = Math.max(from, end - span)
    const frames: VideoSample[] = []
    try {
      for await (const frame of sink.samples(begin, end)) {
        if (frame.timestamp >= end - 1e-6) { frame.close(); continue }
        if (frames.length >= limit) frames.shift()!.close()
        frames.push(frame)
      }
      if (!frames.length) { end = begin; continue }
      const earliest = frames[0]!.timestamp
      span = Math.max(.001, (end - earliest) * limit / frames.length)
      end = earliest
      while (frames.length) yield frames.pop()!
    } finally {
      for (const frame of frames) frame.close()
    }
  }
}

async function pictures(track: InputVideoTrack, source: VideoSampleSource, step: Step, progress: (done: number) => void) {
  const length = durationOf(step)
  const sink = new VideoSampleSink(track)
  const width = Math.ceil(await track.getDisplayWidth() / 2) * 2
  const height = Math.ceil(await track.getDisplayHeight() / 2) * 2
  const pen = new OffscreenCanvas(width, height).getContext('2d', { alpha: false })!
  const emit = async (timestamp: number, duration: number) => {
    const sample = new VideoSample(pen.canvas, { timestamp, duration })
    await source.add(sample).finally(() => sample.close())
    progress(Math.min(1, (timestamp + duration) / length))
  }
  if (held(step)) {
    const still = await sink.getSample(step.from + .000001)
    if (!still) throw new CannotCut('nothing', 'There is no picture here.')
    try { still.draw(pen, 0, 0, width, height) } finally { still.close() }
    for (let i = 0; i < length * 24; i++) await emit(i / 24, 1 / 24)
  } else {
    const reverse = step.mode === 'reverse'
    const frames = reverse ? backwards(sink, step, width * height) : sink.samples(step.from, step.to)
    let until = step.to
    let count = 0
    for await (const frame of frames) {
      const { timestamp, duration } = frame
      const first = Math.max(step.from, timestamp)
      const last = reverse ? until : Math.min(step.to, timestamp + duration)
      if (last <= first) { frame.close(); continue }
      try { frame.draw(pen, 0, 0, width, height) } finally { frame.close() }
      await emit(reverse ? step.to - last : (first - step.from) / rateOf(step), (last - first) / rateOf(step))
      until = first
      count++
    }
    if (!count) throw new CannotCut('nothing', 'There are no pictures here.')
  }
  source.close()
}

async function sound(track: InputAudioTrack, source: AudioSampleSource, step: Step) {
  const channels = await track.getNumberOfChannels()
  const rate = await track.getSampleRate()
  const sink = new AudioSampleSink(track)
  const start = Math.round(step.from * rate)
  const total = Math.round((held(step) || step.to - step.from) * rate)
  const speed = rateOf(step)
  for (let index = 0; index < total; index += rate) {
    const count = Math.min(rate, total - index)
    const begin = start + (step.mode === 'reverse' ? total - index - count : index)
    const pcm = new Float32Array(count * channels)
    if (!held(step)) {
      for await (const sample of sink.samples(Math.max(0, begin / rate - .05), (begin + count) / rate)) {
        try {
          const offset = Math.round(sample.timestamp * rate) - begin
          const frameOffset = Math.max(0, -offset)
          const frameCount = Math.min(sample.numberOfFrames, count - offset) - frameOffset
          if (frameCount > 0) sample.copyTo(pcm.subarray(Math.max(0, offset) * channels), {
            format: 'f32', planeIndex: 0, frameOffset, frameCount,
          })
        } finally { sample.close() }
      }
    }
    const data = step.mode === 'reverse' ? reverseChannels(pcm, channels) : pcm
    const audio = new AudioSample({ data, numberOfChannels: channels, format: 'f32', sampleRate: rate * speed, timestamp: index / rate / speed })
    await source.add(audio).finally(() => audio.close())
  }
  source.close()
}

export async function retime(file: Blob, step: Step, progress: (done: number) => void, destination?: FileSystemFileHandle) {
  durationOf(step)
  const { video, audio, input, codec, config } = await open(file)
  try {
    if (codec.read(config.description!).depth !== 8 || await video.hasHighDynamicRange() || step.to > await video.computeDuration() + .001) {
      throw new CannotCut('encoder', 'The video cannot be retimed.')
    }
    for (const track of audio) if (!await track.canDecode()) throw new CannotCut('sound', 'Cannot decode an audio track.')
    const target = destination ? new StreamTarget(await writeTo(destination), { chunked: true }) : new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
    const film = new VideoSampleSource({ codec: 'avc', quality: QUALITY_HIGH })
    output.addVideoTrack(film)
    const voices = audio.map(() => new AudioSampleSource({ codec: 'aac', bitrate: 192000, transform: { sampleRate: 48000 } }))
    for (const voice of voices) output.addAudioTrack(voice)
    try {
      await output.start()
      await Promise.all([pictures(video, film, step, progress), ...audio.map((track, i) => sound(track, voices[i]!, step))])
      await output.finalize()
    } catch (error) {
      await output.cancel().catch(() => {})
      throw error
    }
    return target instanceof BufferTarget ? new Blob([target.buffer!], { type: 'video/mp4' }) : await destination!.getFile()
  } finally { input.dispose() }
}
