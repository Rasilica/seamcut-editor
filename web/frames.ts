import { AudioBufferSink } from 'mediabunny'
import { speechPCM } from './quiet.ts'
import type { Video } from './video.ts'

export function sceneTimes(duration:number) {
  const step = Math.max(.5,duration/120)
  return Array.from({length:Math.min(120,Math.floor(duration/step))},(_,i)=>(i+.5)*step)
}

function difference(a:Uint8ClampedArray,b:Uint8ClampedArray) {
  let sum = 0
  for (let i=0;i<a.length;i+=4) {
    for (let c=i;c<i+3;c++) sum += Math.abs(a[c]!-b[c]!)
  }
  return sum/(a.length/4*3)
}

// A pan changes pixel positions but usually preserves the palette.
function paletteChange(a:Uint8ClampedArray,b:Uint8ClampedArray) {
  const bin = (p:Uint8ClampedArray,i:number) =>
    (p[i]! >> 5)*64 + (p[i+1]! >> 5)*8 + (p[i+2]! >> 5)
  const delta = new Int32Array(512)
  for (let i=0;i<a.length;i+=4) {
    delta[bin(a,i)]!++
    delta[bin(b,i)]!--
  }
  return delta.reduce((sum,n)=>sum+Math.abs(n),0)*2/a.length
}

export function sceneCuts(samples:Uint8ClampedArray[], step:number) {
  const cuts:number[] = []
  for (let i=2;i+1<samples.length;i++) {
    const before = samples[i-1]!, after = samples[i]!
    // Require a sustained RGB change on both sides to reject single-frame flashes.
    if (difference(before,after)<45 || difference(before,samples[i+1]!)<45) continue
    if (difference(samples[i-2]!,after)<45 || paletteChange(before,after)<.35) continue
    cuts.push(Math.round(i*step*100)/100)
  }
  return cuts
}

export async function scenes(file:File, from:number, to:number, signal:AbortSignal) {
  const times = sceneTimes(to-from)
  if (times.length<4) return []
  const samples = await sample(file,from,times,signal,32,
    ctx=>ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data)
  return sceneCuts(samples,times[1]!-times[0]!)
}

// shortcut: energy and zero crossings can include music. Use a trained VAD for noisy mixes.
export function voiceMask(pcm:Int16Array,count:number) {
  return Array.from({length:count},(_,i)=>{
    let active=0
    const end=Math.min(pcm.length,(i+1)*8000)
    for(let start=i*8000;start+320<=end;start+=320){
      let energy=0,crossings=0
      for(let j=start;j<start+320;j++){
        energy+=pcm[j]!**2
        if(j>start && (pcm[j]!<0)!==(pcm[j-1]!<0))crossings++
      }
      if(energy>320*160**2 && crossings>=3 && crossings<=120)active++
    }
    return active>=4?'1':'0'
  }).join('')
}

export async function trackFaces(video:Video,from:number,to:number,signal:AbortSignal,cuts:readonly number[]=[]) {
  const {file,source}=video
  const count = Math.min(120,Math.max(1,Math.floor((to-from)*2)))
  const times = Array.from({length:count},(_,i)=>Math.min((to-from)/2+i*.5,i*.5+.25))
  const body = new Uint8Array(count*224*224)
  let width = 0
  let n = 0
  await sample(file,from,times,signal,224,ctx=>{
    const {height} = ctx.canvas
    width = ctx.canvas.width
    const {data} = ctx.getImageData(0,0,width,height)
    const origin = n++*224*224 + Math.floor((224-height)/2)*224 + Math.floor((224-width)/2)
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const i = (y*width+x)*4
      body[origin+y*224+x] = (data[i]!*3+data[i+1]!*6+data[i+2]!)/10
    }
  })
  const headers:Record<string,string>={'Content-Type':'application/octet-stream',
    'X-Face-Cuts':JSON.stringify(cuts.map(t=>Math.ceil(t*2)).filter(i=>i>0 && i<count))}
  if(source.audio.length===1){
    try {
      const sink=new AudioBufferSink(source.audio[0]!)
      const pcm=await speechPCM(sink.buffers(from,to),from,to,signal)
      headers['X-Face-Voice']=voiceMask(pcm,count)
    } catch {
      // Keep visual tracking when the browser cannot decode this audio track.
      signal.throwIfAborted()
    }
  }
  const response = await fetch('/api/faces',{method:'POST',body,signal,redirect:'error',headers})
  if (!response.ok) throw Error('Face helper unavailable')
  const values:unknown = await response.json()
  if (!Array.isArray(values) || values.length!==count ||
      !values.every(x=>x===null || (Number.isFinite(x) && x>=0 && x<=1))) throw Error('Invalid tracking')
  return facePath(values,cuts,width)
}

export function facePath(values:readonly (number|null)[], cuts:readonly number[], width:number) {
  if (values.every(x=>x===null)) return undefined
  const position=(x:number)=>Math.max(0,Math.min(1,.5+(x-.5)*224/width))
  return values.map((x,i)=>{
    if(x!==null)return position(x)
    const start=Math.ceil(2*(cuts.findLast(t=>t<=i/2)??0))
    const end=Math.ceil(2*(cuts.find(t=>t>i/2)??Infinity))
    let left=i-1,right=i+1
    while(left>=start && values[left]===null)left--
    while(right<end && values[right]===null)right++
    const a=left>=start?values[left]:null
    const b=right<end?values[right]:null
    if(a!=null && b!=null && (right-left<=3 || (right-left<=5 && Math.abs(a-b)<.08))){
      return position(a+(b-a)*(i-left)/(right-left))
    }
    if(a!=null && i-left===1)return position(a)
    if(b!=null && right-i===1)return position(b)
    return .5
  })
}

export function frames(file: File, from: number, to: number, signal: AbortSignal) {
  return sample(file,from,[1,3,5,7].map(n=>(to-from)*n/8),signal,320,
    ctx=>ctx.canvas.toDataURL('image/jpeg',.8).split(',')[1]!)
}

export async function thumbnail(file:File,time:number,signal:AbortSignal,size=192) {
  const [image] = await sample(file,0,[time],signal,size,ctx=>ctx.canvas)
  return image!
}

async function sample<T>(file:File, from:number, times:number[], signal:AbortSignal,
                         size:number, read:(ctx:CanvasRenderingContext2D)=>T) {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  const url = URL.createObjectURL(file)
  function wait(event: string) {
    return new Promise<void>((resolve,reject) => {
      signal.throwIfAborted()
      const fail = () => finish(false)
      const ready = () => finish(true)
      const timer = setTimeout(fail,10000)
      function finish(ok: boolean) {
        clearTimeout(timer)
        video.removeEventListener(event,ready)
        video.removeEventListener('error',fail)
        signal.removeEventListener('abort',fail)
        if (ok) resolve()
        else reject(Error('Frame unavailable'))
      }
      video.addEventListener(event,ready)
      video.addEventListener('error',fail)
      signal.addEventListener('abort',fail)
    })
  }
  try {
    video.src = url
    await wait('loadedmetadata')
    const canvas = document.createElement('canvas')
    const scale = Math.min(1,size/Math.max(video.videoWidth,video.videoHeight))
    canvas.width = Math.max(1,Math.round(video.videoWidth*scale))
    canvas.height = Math.max(1,Math.round(video.videoHeight*scale))
    const ctx = canvas.getContext('2d')!
    const images:T[] = []
    for (const time of times) {
      video.currentTime = from+time
      await wait('seeked')
      ctx.drawImage(video,0,0,canvas.width,canvas.height)
      images.push(read(ctx))
    }
    return images
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
