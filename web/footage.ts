import {gaps} from './quiet.ts'
import {bestWindow,cutShift} from './direction.ts'
import {AudioBufferSink,ALL_FORMATS,BlobSource,CanvasSink,Input} from 'mediabunny'

export type Picture=ImageBitmap|HTMLCanvasElement|OffscreenCanvas
export type Footage={name:string,image:ImageBitmap}|{name:string,video:Awaited<ReturnType<typeof openVideo>>}

async function openVideo(file:File){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try{
    const track=await input.getPrimaryVideoTrack()
    if(!track)throw Error('Missing video')
    const start=await track.getFirstTimestamp(),end=await track.computeDuration()
    const sink=new CanvasSink(track,{width:720,height:1280,fit:'cover'})
    if(!(end>start) || !await sink.getCanvas(start))throw Error('Unreadable video')
    const at=(seconds:number)=>Math.min(start+seconds,Math.max(start,end-.000001))
    return {input,sink,at,start,end,track,offset:0}
  }catch(error){input.dispose();throw error}
}

export function release(m:Footage){
  if('video' in m)m.video.input.dispose()
  else m.image.close()
}

export async function* sequence(images:(Footage|undefined)[],times:number[]){
  for(let i=0;i<3;i++){
    const m=images[i],count=Math.round((times[i+1]!-times[i]!)*24)
    if(m && 'video' in m){
      const {sink,at}=m.video
      const stamps=Array.from({length:count},(_,n)=>at(n/24))
      for await(const frame of sink.canvasesAtTimestamps(stamps)){
        if(!frame)throw Error('Missing video frame')
        yield frame.canvas
      }
    }else for(let n=0;n<count;n++)yield undefined
  }
}

export async function loadFootage(files:File[]){
  if(!files.length || files.length>12)throw Error('Choose 1–12 files')
  const results:Footage[]=[]
  try{
    for(const file of files){
      if(file.type.startsWith('video/')){
        results.push({name:file.name,video:await openVideo(file)})
        continue
      }
      const image=await createImageBitmap(file)
      const scale=1440/Math.max(image.width,image.height)
      if(scale>=1)results.push({name:file.name,image})
      else try {
        results.push({name:file.name,image:await createImageBitmap(image,{
          resizeWidth:Math.max(1,Math.round(image.width*scale)),
          resizeHeight:Math.max(1,Math.round(image.height*scale))})})
      } finally {image.close()}
    }
    return results
  }catch(error){
    results.forEach(release)
    throw error
  }
}

export async function trimShots(images:(Footage|undefined)[],times:number[]){
  const result=[]
  for(const [i,m] of images.entries()){
    if(!m || !('video' in m)){result.push(m);continue}
    const {track,start,end}=m.video
    const length=times[i+1]!-times[i]!
    const spare=Math.max(0,end-start-length)
    if(spare<1/24){result.push(m);continue}
    const offsets=[0,.25,.5,.75,1].map(x=>Math.floor(x*spare*24)/24)
    const sink=new CanvasSink(track,{width:18,height:32,fit:'cover'})
    const windows=[]
    for(const offset of offsets){
      const frames=[]
      for(const phase of [0,.25,.5,.75,.98]){
        const frame=await sink.getCanvas(start+offset+Math.min(length,end-start)*phase)
        if(!frame)throw Error('Missing sample')
        const pixels=frame.canvas.getContext('2d')!.getImageData(0,0,18,32).data
        frames.push(Array.from(pixels.filter((_,j)=>j%4!==3)))
      }
      windows.push(frames)
    }
    const offset=offsets[bestWindow(windows)]!
    result.push({...m,video:{...m.video,offset,at:(seconds:number)=>Math.min(start+offset+seconds,end-.000001)}})
  }
  return result
}

export async function searchShots(topics:string[]){
  const used:number[]=[],files:File[]=[]
  for(const topic of topics){
    const response=await fetch('/api/footage',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({topic,used})})
    if(!response.ok)throw Error(String(response.status))
    const [id,author]=JSON.parse(response.headers.get('X-Credit')!)
    used.push(id)
    files.push(new File([await response.blob()],author+' · https://www.pexels.com/video/'+id+'/',{type:'video/mp4'}))
  }
  return loadFootage(files)
}

export async function matchShots(media:Footage[],times:number[],scenes:import('./board.ts').Scene[],provider:string,
    review?:{images:(Footage|undefined)[],draw:(canvas:HTMLCanvasElement,time:number,picture?:Picture)=>void}){
  const cells=media.flatMap(m=>{
    const duration='video' in m?m.video.end-m.video.start:0
    const count=duration?Math.min(5,Math.max(3,Math.ceil(duration/5))):1
    return Array.from({length:count},(_,i)=>({m,center:duration*(i+.5)/count}))
  })
  const canvas=document.createElement('canvas')
  const cols=Math.max(review?3:1,Math.min(cells.length,6))
  const top=review?630:0
  canvas.width=cols*144
  canvas.height=top+Math.ceil(cells.length/cols)*210
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'
  ctx.font='bold 20px sans-serif'
  if(review){
    const preview=document.createElement('canvas')
    preview.width=720
    preview.height=1280
    for(const [i,m] of review.images.entries()){
      for(const [j,phase] of [.1,.5,.9].entries()){
        const elapsed=(times[i+1]!-times[i]!)*phase
        const video=m && 'video' in m?m.video:undefined
        const frame=video?await video.sink.getCanvas(video.at(elapsed)):null
        if(video && !frame)throw Error('Missing preview')
        review.draw(preview,times[i]!+elapsed,frame?.canvas)
        ctx.drawImage(preview,21+j*144,i*210,102,180)
      }
      ctx.fillText('ABC'[i]!,65,i*210+202)
    }
  }
  for(const [i,{m,center}] of cells.entries()){
    const picture='image' in m?m.image:(await m.video.sink.getCanvas(m.video.start+center))?.canvas
    if(!picture)throw Error('Missing sample')
    const x=i%cols*144,y=top+Math.floor(i/cols)*210
    const scale=Math.min(140/picture.width,180/picture.height)
    ctx.drawImage(picture,x+72-picture.width*scale/2,y,picture.width*scale,picture.height*scale)
    ctx.fillText(String(i+1),x+60,y+202)
  }
  const sheet=canvas.toDataURL('image/jpeg',.78).split(',')[1]
  const response=await fetch('/api/match',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({provider,scenes,sheet,count:cells.length,review:review?true:undefined})})
  if(!response.ok)throw Error('Matching failed')
  const ids:unknown=await response.json()
  if(!Array.isArray(ids)||ids.length!==3||(!review&&!ids.some(Boolean))||ids.some((n,i)=>!Number.isInteger(n)
     ||n<0||n>cells.length||(n && ids.indexOf(n)!==i)))throw Error('Invalid selection')
  return ids.map((n,i)=>{
    if(!n)return review?.images[i]
    const {m,center}=cells[n-1]!
    if('image' in m)return m
    const {start,end}=m.video,length=times[i+1]!-times[i]!
    const offset=Math.max(0,Math.min(end-start-length,center-length/2))
    return {...m,video:{...m.video,offset,at:(seconds:number)=>m.video.at(offset+seconds)}}
  })
}


export async function paceShots(images:(Footage|undefined)[],times:number[]){
  const cuts=[...times]
  let audio=false
  for(const [i,m] of images.slice(0,2).entries()){
    if(!m || !('video' in m))continue
    const {input,track,start,offset,end}=m.video
    const center=start+offset+times[i+1]!-cuts[i]!
    if(center>=end || center-11/24<start+offset)continue
    const sink=new CanvasSink(track,{width:18,height:32,fit:'cover'})
    const stamps=Array.from({length:22},(_,j)=>center+(j-11)/24)
    const motion:number[]=[]
    let last:Uint8ClampedArray|undefined
    for await(const frame of sink.canvasesAtTimestamps(stamps.map(t=>Math.min(t,end-.000001)))){
      if(!frame)throw Error('Missing cut sample')
      const pixels=frame.canvas.getContext('2d')!.getImageData(0,0,18,32).data
      if(last){
        let delta=0
        for(let j=0;j<pixels.length;j++)delta+=Math.abs(pixels[j]!-last[j]!)
        motion.push(delta/(18*32*3))
      }
      last=pixels
    }
    const pauses:number[]=[]
    try{
      const sound=await input.getPrimaryAudioTrack()
      if(sound && await sound.canDecode()){
        const from=center-.75,to=Math.min(end,center+.75)
        const quiet=await gaps(new AudioBufferSink(sound).buffers(from,to),from,to,.16,.06)
        for(let n=-10;n<=10;n++){
          const time=center+n/24
          if(quiet.some(([a,b])=>a<=time && time<=b))pauses.push(n)
        }
      }
    }catch{ /* Unsupported audio leaves visual scoring available. */ }
    audio ||= pauses.length>0
    const valid=motion.map((v,j)=>center+(j-10)/24>=end?Infinity:v)
    cuts[i+1]=(Math.round(times[i+1]!*24)+cutShift(valid,pauses))/24
  }
  return {cuts,audio}
}

export async function referenceFrames(file:File){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try{
    const track=await input.getPrimaryVideoTrack()
    if(!track)throw Error('Missing video')
    const start=await track.getFirstTimestamp()
    const length=Math.min(15,(await track.computeDuration())-start)
    if(!(length>=1))throw Error('Too short')
    const sink=new CanvasSink(track,{width:96,height:96,fit:'fill'})
    const frames:Uint8ClampedArray[]=[]
    const points=Array.from({length:60},(_,i)=>start+length*i/60)
    for await(const frame of sink.canvasesAtTimestamps(points)){
      if(!frame)throw Error('Missing frame')
      frames.push(frame.canvas.getContext('2d')!.getImageData(0,0,96,96).data)
    }
    return frames
  }finally{input.dispose()}
}

export function sameShot(a:Footage|undefined,b:Footage|undefined){
  return a===b || !!(a && b && 'video' in a && 'video' in b &&
    a.video.input===b.video.input && Math.abs(a.video.offset-b.video.offset)<1/24)
}
