import { convertPCM, mixPair, validStem, type Stem } from './dual.ts'
import {
  ALL_FORMATS, BlobSource, Input, AudioSample, AudioSampleSink, AudioSampleSource, BufferTarget, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH,
  StreamTarget, VideoSample, VideoSampleSink, VideoSampleSource, type InputAudioTrack, type InputVideoTrack,
} from 'mediabunny'
import { CannotCut, open } from 'seamcut'
import { writeTo } from 'seamcut/editor'
import { durationOf, held, rateOf, reverseChannels, type Step } from './retime.ts'

export type RenderStep = Step | {mode:'proxy'; from:0; to:number} | {mode:'vp9'; from:0; to:number}
type SoundStep = RenderStep | (Stem & {mode:'stem'})
const speedOf = (step:SoundStep) => step.mode === 'stem' || step.mode === 'proxy' || step.mode === 'vp9' ? 1 : rateOf(step)
const freezeOf = (step:SoundStep) => step.mode === 'stem' || step.mode === 'proxy' || step.mode === 'vp9' ? 0 : held(step)

// Decode short windows forward. Keep only a bounded tail, then continue before its first frame.
async function* backwards(sink: VideoSampleSink, { from, to }: RenderStep, pixels: number) {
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

async function pictures(track: InputVideoTrack, source: VideoSampleSource, step: RenderStep, progress: (done: number) => void) {
  const length = step.mode === "proxy" || step.mode === "vp9" ? step.to : durationOf(step)
  const sink = new VideoSampleSink(track)
  const w = await track.getDisplayWidth(), h = await track.getDisplayHeight()
  const edge = Math.max(w, h)
  const coded = Math.max(await track.getCodedWidth(), await track.getCodedHeight())
  // Anamorphic expansion can exceed the encoder limit even for a supported coded size.
  const shrink = step.mode !== 'proxy' && edge > coded && !await canEncodeVideo('avc', {
    width: Math.ceil(w / 2) * 2, height: Math.ceil(h / 2) * 2, quality: QUALITY_HIGH,
  })
  const scale = step.mode === 'proxy' ? Math.min(1, 640 / edge) : shrink ? coded / edge : 1
  const even = (side: number) => Math.max(2, (scale < 1 ? Math.round : Math.ceil)(side * scale / 2) * 2)
  const width = even(w), height = even(h)
  const pen = new OffscreenCanvas(width, height).getContext('2d', { alpha: false })!
  const emit = async (timestamp: number, duration: number) => {
    const sample = new VideoSample(pen.canvas, { timestamp, duration })
    await source.add(sample).finally(() => sample.close())
    progress(Math.min(1, (timestamp + duration) / length))
  }
  if (freezeOf(step)) {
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
      await emit(reverse ? step.to - last : (first - step.from) / speedOf(step), (last - first) / speedOf(step))
      until = first
      count++
    }
    if (!count) throw new CannotCut('nothing', 'There are no pictures here.')
  }
  source.close()
}

async function sound(track: InputAudioTrack, source: AudioSampleSource, step: SoundStep, second?: InputAudioTrack, progress?:(n:number)=>void) {
  const first = {hz:await track.getSampleRate(), width:await track.getNumberOfChannels()}
  const next = second && {hz:await second.getSampleRate(), width:await second.getNumberOfChannels()}
  const channels = Math.max(first.width,next?.width ?? 0)
  const rate = next && next.hz !== first.hz ? 48000 : first.hz
  const sink = new AudioSampleSink(track)
  const other = second && new AudioSampleSink(second)
  async function read(sink: AudioSampleSink, begin: number, count: number) {
    const {hz,width} = sink===other ? next! : first
    const pos = begin * hz / rate
    const start = Math.floor(pos)
    const frames = hz===rate ? count : Math.ceil(count*hz/rate)+1
    const pcm = new Float32Array(frames * width)
    if (!freezeOf(step)) {
      for await (const sample of sink.samples(Math.max(0, start / hz - .05), (start + frames) / hz)) {
        try {
          const offset = Math.round(sample.timestamp * hz) - start
          const frameOffset = Math.max(0, -offset)
          const frameCount = Math.min(sample.numberOfFrames, frames - offset) - frameOffset
          if (frameCount > 0) sample.copyTo(pcm.subarray(Math.max(0, offset) * width), {
            format: 'f32', planeIndex: 0, frameOffset, frameCount,
          })
        } finally { sample.close() }
      }
    }
    return hz===rate && width===channels ? pcm : convertPCM(pcm,hz,width,rate,channels,count,pos-start)
  }
  const start = Math.round(step.from * rate)
  const total = Math.round((freezeOf(step) || step.to - step.from) * rate)
  const speed = speedOf(step)
  for (let index = 0; index < total; index += rate) {
    const count = Math.min(rate, total - index)
    const begin = start + (step.mode === 'reverse' ? total - index - count : index)
    const silent = step.mode==='mix' && step.levels!.every(n=>n===0)
    const pcm = silent ? new Float32Array(count*channels) : await read(sink, begin, count)
    const mixed = !silent && step.mode === 'mix' && other
      ? mixPair(pcm, await read(other, begin, count), step.levels!) : pcm
    const data = step.mode === 'reverse' ? reverseChannels(pcm, channels) : mixed
    const audio = new AudioSample({ data, numberOfChannels: channels, format: 'f32', sampleRate: rate * speed, timestamp: index / rate / speed })
    await source.add(audio).finally(() => audio.close())
    progress?.((index+count)/total)
  }
  source.close()
}

export async function retime(file: Blob, step: RenderStep, progress: (done: number) => void, destination?: FileSystemFileHandle) {
  if (step.mode === 'vp9') {
    if (!destination && !(step.to > 0 && step.to <= 60)) throw new DOMException('Temporary storage unavailable', 'QuotaExceededError')
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
    try {
      const video = await input.getPrimaryVideoTrack()
      if (!video || await video.getCodec() !== 'vp9') throw new CannotCut('encoder', 'Expected VP9 video.')
      if (!destination) {
        const w = await video.getCodedWidth(), h = await video.getCodedHeight()
        if (Math.max(w, h) > 1920 || Math.min(w, h) > 1080) {
          throw new DOMException('Temporary storage unavailable', 'QuotaExceededError')
        }
      }
      return await render(video, await input.getAudioTracks(), step, progress, destination)
    } finally { input.dispose() }
  }
  if (step.mode !== "proxy") durationOf(step)
  else if (!destination || step.from !== 0 || !Number.isFinite(step.to) || step.to <= 0) throw Error("Proxy needs temporary storage")
  const { video, audio, input, codec, config } = await open(file)
  try {
    if (codec.read(config.description!).depth !== 8 || await video.hasHighDynamicRange() || step.to > await video.computeDuration() + .001) {
      throw new CannotCut('encoder', 'The video cannot be retimed.')
    }
    return await render(video, audio, step, progress, destination)
  } finally { input.dispose() }
}

async function render(video: InputVideoTrack, audio: readonly InputAudioTrack[], step: RenderStep, progress: (done: number) => void, destination?: FileSystemFileHandle) {
  for (const track of audio) if (!await track.canDecode()) throw new CannotCut('sound', 'Cannot decode an audio track.')
  if (step.mode === 'mix') {
    if(audio.length!==2) throw new CannotCut('sound','Expected two tracks.')
    const [a,b]=await Promise.all(audio.map(t=>t.getNumberOfChannels()))
    if(a!==b && Math.max(a!,b!)>2) throw new CannotCut('sound','Incompatible channels.')
  }
  const outputs = step.mode === 'mix' ? audio.slice(0, 1) : audio
  const target = destination ? new StreamTarget(await writeTo(destination), { chunked: true }) : new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  const film = new VideoSampleSource(step.mode === 'proxy' ? {codec:'avc',bitrate:900000,keyFrameInterval:0.5} : { codec: 'avc', quality: QUALITY_HIGH })
  output.addVideoTrack(film)
  const voices = outputs.map(() => new AudioSampleSource({ codec: 'aac', bitrate: 192000, transform: { sampleRate: 48000 } }))
  for (const voice of voices) output.addAudioTrack(voice)
  try {
    await output.start()
    await Promise.all([pictures(video, film, step, progress), ...outputs.map((track, i) =>
      sound(track, voices[i]!, step, step.mode === 'mix' ? audio[1] : undefined))])
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  }
  return target instanceof BufferTarget ? new Blob([target.buffer!], { type: 'video/mp4' }) : await destination!.getFile()
}

async function checkPair(audio:readonly InputAudioTrack[]) {
  if(audio.length!==2) throw new CannotCut('sound','Expected two tracks.')
  for(const track of audio) {
    if(![1,2].includes(await track.getNumberOfChannels()) || !await track.canDecode())
      throw new CannotCut('sound','Expected mono or stereo audio.')
  }
}

export async function extract(file:File, stem:Stem, progress:(n:number)=>void, destination?:FileSystemFileHandle) {
  if(!validStem(stem) || (!destination && stem.to-stem.from>60)) throw Error('Invalid interval or missing temporary storage')
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try {
    const audio=await input.getAudioTracks()
    await checkPair(audio)
    const video=await input.getPrimaryVideoTrack()
    if(!video || stem.to>await video.computeDuration()+.001) throw Error('Invalid stem interval')
    const target=destination ? new StreamTarget(await writeTo(destination),{chunked:true}) : new BufferTarget()
    const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target})
    const voice=new AudioSampleSource({codec:'aac',bitrate:192000,transform:{sampleRate:48000}})
    output.addAudioTrack(voice)
    try {
      await output.start()
      await sound(audio[stem.track]!,voice,{...stem,mode:'stem'},undefined,progress)
      await output.finalize()
    } catch(error) {
      await output.cancel().catch(()=>{})
      throw error
    }
    return target instanceof BufferTarget ? new Blob([target.buffer!],{type:'audio/mp4'}) : await destination!.getFile()
  } finally { input.dispose() }
}
