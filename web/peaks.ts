import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'
import { audioOf } from 'seamcut/editor'
import { note } from './film.ts'
import type { Layer } from './background.ts'

const cache = new WeakMap<File,Promise<Float32Array>>()

const ready=new WeakMap<File,{duration:number;values:Float32Array}>()
export function peak(file:File,time:number) {
  const data=ready.get(file)
  return data?.values[Math.floor(time*data.values.length/data.duration)]??0
}

async function peaks(file: File, duration: number) {
  const input = new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try {
    const track = await audioOf(input)
    const start = Math.max(0,await track.getFirstTimestamp())
    const values = new Float32Array(Math.min(8192,Math.ceil(duration*60)))
    const sink = new AudioBufferSink(track)
    for await(const {buffer,timestamp} of sink.buffers()){
      for(let channel=0;channel<buffer.numberOfChannels;channel++){
        const data=buffer.getChannelData(channel)
        const base=(timestamp-start)*values.length/duration
        const stride=values.length/(buffer.sampleRate*duration)
        for(let i=0;i<data.length;i++){
          const bin=Math.floor(base+i*stride)
          if(bin>=0 && bin<values.length) values[bin]=Math.max(values[bin]!,Math.abs(data[i]!))
        }
      }
    }
    ready.set(file,{duration,values})
    return values
  } finally {
    input.dispose()
  }
}

export function drawPeaks(el:HTMLElement, layer:Layer, length:number, duration:number) {
  const {file,offset=0}=layer
  let pending=cache.get(file)
  if(!pending){
    pending=peaks(file,duration)
    cache.set(file,pending)
  }
  const canvas=el.querySelector('canvas') ?? document.createElement('canvas')
  if(!canvas.parentNode) el.append(canvas)
  const key=offset+'-'+length
  if(canvas.dataset['range']===key && owners.get(canvas)===file) return
  owners.set(canvas,file)
  canvas.dataset['range']=key
  canvas.width=Math.min(2048,Math.ceil(length*60))
  canvas.height=32
  delete canvas.dataset['ready']
  pending.then(values=>{
    if(!el.isConnected || owners.get(canvas)!==file || canvas.dataset['range']!==key) return
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#8fffd9'
    for(let i=0;i<canvas.width;i++){
      const index=Math.floor((offset+length*i/canvas.width)*values.length/duration)
      const end=Math.ceil((offset+length*(i+1)/canvas.width)*values.length/duration)
      let peak=0
      for(let j=index;j<end;j++) peak=Math.max(peak,values[j]??0)
      const h=Math.max(1,Math.sqrt(peak)*32)
      ctx.fillRect(i,16-h/2,1,h)
    }
    canvas.dataset['ready']='true'
  }).catch(note)
}
const owners=new WeakMap<HTMLCanvasElement,File>()
