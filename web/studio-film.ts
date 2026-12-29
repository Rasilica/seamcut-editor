import { AudioBufferSource, ALL_FORMATS, BlobSource, Input, VideoSampleSink, BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny'
import {clicks} from './direction.ts'
import {visibleArt} from './board.ts'
import type {sequence,Footage,Picture} from './footage.ts'
export type Draw=(canvas:HTMLCanvasElement,time:number,picture?:Picture)=>void

export async function encode(draw:Draw,frames:ReturnType<typeof sequence>, progress:(n:number)=>void,sound?:number[]) {
  const canvas=document.createElement('canvas')
  canvas.width=720
  canvas.height=1280
  const target=new BufferTarget()
  const output=new Output({target,format:new Mp4OutputFormat()})
  const video=new CanvasSource(canvas,{codec:'avc',bitrate:3500000})
  output.addVideoTrack(video)
  const audio=sound?new AudioBufferSource({codec:'aac',bitrate:96000}):undefined
  if(audio)output.addAudioTrack(audio)
  try {
    await output.start()
    if(audio && sound){
      const buffer=new AudioBuffer({length:720000,sampleRate:48000,numberOfChannels:1})
      buffer.getChannelData(0).set(clicks(sound))
      await audio.add(buffer)
      audio.close()
    }
    let frame=0
    for await(const picture of frames){
      draw(canvas,frame/24,picture)
      await video.add(frame/24,1/24)
      if(frame%24===0) progress(frame/24)
      frame++
    }
    await output.finalize()
  } catch(error) {
    await output.cancel().catch(()=>{})
    throw error
  }
  return new File([target.buffer!], 'Seamcut-'+Date.now()+'.mp4',{type:'video/mp4'})
}

export async function inspectMovie(file:File,times:number[],sound:boolean,images:(Footage|undefined)[],draw:Draw){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try {
    const video=await input.getPrimaryVideoTrack()
    if(!video || (await input.getAudioTracks()).length!==Number(sound) || await video.getDisplayWidth()!==720 ||
      await video.getDisplayHeight()!==1280 || Math.abs(await video.computeDuration()-15)>.04) throw Error()
    const sink=new VideoSampleSink(video)
    const ctx=new OffscreenCanvas(90,160).getContext('2d',{willReadFrequently:true})!
    for(const [i,start] of times.slice(0,3).entries()){
      const time=Math.floor((start+times[i+1]!)*12)/24
      const frame=await sink.getSample(time)
      if(!frame) throw Error()
      try {frame.draw(ctx,0,0,90,160)} finally {frame.close()}
      const actual=ctx.getImageData(0,20,90,75).data
      if(images[i]){
        const reference=document.createElement('canvas')
        reference.width=720
        reference.height=1280
        const asset=images[i]!
        const picture='video' in asset?await asset.video.sink.getCanvas(asset.video.at(Math.round((time-start)*24)/24)):null
        if('video' in asset && !picture)throw Error('Missing reference')
        draw(reference,time,picture?.canvas)
        ctx.drawImage(reference,0,0,90,160)
        const expected=ctx.getImageData(0,20,90,75).data
        let error=0
        for(let j=0;j<actual.length;j++)error+=Math.abs(actual[j]!-expected[j]!)
        if(error>actual.length*18)throw Error('Media mismatch')
      }else if(!visibleArt(actual)) throw Error()
    }
  } finally {input.dispose()}
}

export function download(file:File){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=file.name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
