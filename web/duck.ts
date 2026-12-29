import { AudioBufferSink } from 'mediabunny'
import type { Plan } from 'seamcut-timeline'
import type { Video } from './video.ts'
import type { Layer } from './background.ts'
import { speechPCM } from './quiet.ts'
import { voiceMask } from './frames.ts'
import { duckKeys, validGain } from './automation.ts'

const ko=document.documentElement.lang==='ko'
export async function dialogue(layer:Layer,plan:Plan,videoOf:(part:Plan[number])=>Video,speed:number,current:()=>boolean) {
  const {at,offset=0,duration=Infinity}=layer
  const ranges:[number,number][]=[]
  const signal=new AbortController().signal
  for(const part of plan){
    const start=Math.max(at,part.at/speed)
    const end=Math.min(at+duration,(part.at+part.to-part.from)/speed)
    const audio=videoOf(part).source.audio
    if(!part.volume || end<=start || !audio.length) continue
    if(audio.length!==1) throw Error(ko?'본편 음성 트랙이 하나일 때만 사용할 수 있습니다.':'Use a single main audio track.')
    const sink=new AudioBufferSink(audio[0]!)
    const from=part.from+start*speed-part.at
    const stop=Math.min(part.to,part.from+end*speed-part.at)
    for(let t=from;t<stop;t+=30){
      if(!current()) return []
      const to=Math.min(stop,t+30)
      const pcm=await speechPCM(sink.buffers(t,to),t,to,signal)
      const mask=voiceMask(pcm,Math.ceil(pcm.length/8000))
      for(const match of mask.matchAll(/1+/g)){
        const a=t+match.index!*.5
        ranges.push([start-at+(a-from)/speed,Math.min(duration,start-at+(Math.min(to,a+match[0].length*.5)-from)/speed)])
      }
    }
  }
  const keys=duckKeys(ranges,offset,duration)
  if(!validGain(keys)) throw Error(ko?'구간이 너무 많습니다. 더 짧은 배경음을 선택하세요.':'Too many points. Use a shorter background clip.')
  return keys
}
