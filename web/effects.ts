import {neutral} from 'seamcut/editor'
import {rowIds,setTrim} from './mix.ts'
import type {Work} from './keep.ts'
import type {Looks} from './studio-tools.ts'
import {voicePresets} from './tone.ts'

export function effects(state:Work, data:unknown, ko:boolean){
  if(!data || typeof data!=='object' || Array.isArray(data) ||
     Object.keys(data).some(k=>!['voice','duck','bend','track','volume'].includes(k))) throw Error()
  const {voice,duck,bend,track,volume}=data as Record<string,unknown>
  let {view,background}=state
  const lines:string[]=[]
  if(track!==undefined || volume!==undefined){
    if(typeof track!=='number'||!Number.isInteger(track)||track<2||track>99||
       typeof volume!=='number'||!Number.isInteger(volume)||volume<0||volume>100) throw Error()
    const index=rowIds(background).indexOf(track-2)
    const next=setTrim(background,track-2,volume/100)
    if(index<0 || next===background) throw RangeError()
    lines.push('A'+track+' · '+Math.round((background[index]!.mixGain??1)*100)+'% → '+volume+'%')
    background=next
  }
  if(voice!==undefined || duck!==undefined){
    const audio={gate:false,normalize:false,duck:false,...view.audio} as NonNullable<typeof view.audio> & {eq?:readonly number[]}
    if(voice!==undefined){
      if(voice!=='dialogue' && voice!=='warm' && voice!=='reset') throw Error()
      if(voice==='reset') delete audio.eq
      else audio.eq=voicePresets[voice]
      lines.push(ko?'본편 EQ·압축 → '+({dialogue:'대화',warm:'따뜻한 음성',reset:'초기화'})[voice]:'Main EQ & compression → '+voice)
    }
    if(duck!==undefined){
      if(typeof duck!=='boolean') throw Error()
      lines.push(ko?'전체 배경음 자동 낮춤 (내보내기 전용) → '+(duck?'켜기':'끄기'):'Ducking (export only) → '+(duck?'on':'off'))
    }
    view={...view,audio:{...audio,duck:duck??audio.duck}}
  }
  if(bend!==undefined){
    if(typeof bend!=='number'||!Number.isInteger(bend)||Math.abs(bend)>100) throw Error()
    const grade= view.grade??neutral
    const look=(grade as {look?:Looks}).look
    lines.push((ko?'중간톤 커브':'Midtone curve')+' · '+(look?.bend??0)+' → '+bend)
    const next={...grade,look:{...look,bend}}
    view={...view,grade:next}
  }
  if(!lines.length) throw Error()
  return {settings:{view,background},summary:lines.join('\n')}
}
