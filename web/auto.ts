import { ALL_FORMATS, AudioBufferSink, BlobSource, Input, VideoSampleSink } from 'mediabunny'
import { original } from 'seamcut/editor'
import { dark,drift,pages,steady } from './finish.ts'
import { scenes,trackFaces } from './frames.ts'
import { parseRecipe,type Recipe } from './recipe.ts'
import { speechPCM } from './quiet.ts'
import { save,download } from './save.ts'
import { firstStory,leadIn,story,proofread } from './story.ts'
import type { Piece } from 'seamcut-timeline'
import type { Video } from './video.ts'
import type { Inset } from 'seamcut-compose'

async function cards(title:string,plan:ReturnType<typeof story>,keyword?:string){
  const canvas=new OffscreenCanvas(1080,520)
  const ctx=canvas.getContext('2d')!
  ctx.textAlign='center'
  const layers:Inset[]=[]
  async function add(at:number,duration:number,lines:string[]){
    if(layers.length>=180)throw Error('Too many caption cards')
    ctx.fillStyle='#101917'
    ctx.fillRect(0,0,1080,520)
    ctx.fillStyle='#9eead3'
    ctx.font='bold 54px sans-serif'
    ctx.fillText(title,505,92,860)
    ctx.fillRect(443,128,124,3)
    ctx.font='bold 62px sans-serif'
    lines.forEach((line,i)=>{
      ctx.fillStyle=keyword && line.includes(keyword)?'#ffe599':'white'
      ctx.fillText(line,505,242+i*80-(lines.length-1)*40)
    })
    const file=new File([await canvas.convertToBlob()],'caption.png')
    layers.push({file,at,duration,scale:100,x:50,y:100,opacity:100})
  }
  await add(0,65,[])
  for(const cue of plan.cues){
    const parts=pages(cue.text,s=>ctx.measureText(s).width)
    const length=(cue.to-cue.from)/parts.length
    for(const [i,lines] of parts.entries())await add(cue.from+i*length,length,lines)
  }
  return layers
}

async function checkShort(file:Blob,expected:number,signal:AbortSignal){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try {
    const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack()
    if(!v || !a || await v.getDisplayWidth()!==1080 || await v.getDisplayHeight()!==1920)throw Error('Missing audio or incorrect portrait output')
    const length=await v.computeDuration()
    if(drift(length,expected) || drift(length,await a.computeDuration()) ||
        drift(await v.getFirstTimestamp(),await a.getFirstTimestamp()))throw Error('A/V time mismatch')
    const sink=new VideoSampleSink(v)
    const pen=new OffscreenCanvas(32,32).getContext('2d',{willReadFrequently:true})!
    const black:number[]=[]
    for(let i=0;i<12;i++){
      signal.throwIfAborted()
      const time=length*(i+.5)/12
      const sample=await sink.getSample(time)
      if(!sample)throw Error('Unreadable video')
      try {sample.draw(pen,0,0,32,32)} finally {sample.close()}
      if(dark(pen.getImageData(0,0,32,22).data))black.push(Math.round(time))
    }
    return black
  } finally {input.dispose()}
}

export async function speech(video:Video,piece:Piece,signal:AbortSignal){
  const words:Recipe['captions']=[]
  const sink=new AudioBufferSink(video.source.audio[0]!)
  for(let from=piece.from;from<piece.to;from+=300){
    const to=Math.min(piece.to,from+300)
    const pcm=await speechPCM(sink.buffers(from,to),from,to,signal)
    const r=await fetch('/api/transcribe',{method:'POST',body:pcm.buffer,signal,redirect:'error',
      headers:{'Content-Type':'application/octet-stream'}})
    if(!r.ok)throw Error('Whisper · --whisper')
    for(const cue of parseRecipe(await r.text(),to-from).captions){
      const offset=from-piece.from
      words.push({...cue,from:cue.from+offset,to:cue.to+offset})
    }
  }
  return words
}

async function corrections(cues:Recipe['captions'],duration:number,signal:AbortSignal,list:string){
  if(list){
    const fixes=list.split('\n').filter(line=>line.trim()).map(line=>line.split('=').map(s=>s.trim()))
    if(fixes.some(pair=>pair.length!==2 || pair.some(s=>!s)))throw Error('Expected original=correction')
    return {fixes}
  }
  const r=await fetch('/api/plan',{method:'POST',signal,redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({duration,captions:cues.map(c=>c.text),images:[],proofread:true,request:'ko'})})
  if(!r.ok)throw Error('Ollama · --ollama')
  return r.json()
}

export async function autoShort(video:Video,piece:Piece,existing:Recipe['captions'],request:string,reply:string,
  signal:AbortSignal,tell:(s:string)=>void,t:(ko:string,en:string)=>string,proof:boolean,list:string,
  inspect?:(cues:Recipe['captions'])=>Promise<ReturnType<typeof proofread>>){
  if(inspect && existing.length)throw Error(t('기존 자막은 타임라인에서 수정하세요','Edit existing captions on the timeline'))
  tell(t('대본 분석 중','Reading transcript'))
  const captions=existing.length?existing:await speech(video,piece,signal)
  if(!captions.length)throw Error(t('인식한 말이 없습니다','No speech'))
  const duration=piece.to-piece.from
  if(!reply){
    tell(t('도입·핵심·결말이 있는 장면 선정 중','Choosing a complete story'))
    const r=await fetch('/api/plan',{method:'POST',signal,redirect:'error',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({duration,captions,images:[],shorts:true,request:
        'Best first: a self-contained 57–60 second story with hook, development and conclusion. Start at exact cue time. Title in transcript language, max 16 characters. '+request.slice(0,300)})})
    if(!r.ok)throw Error('Ollama · --ollama')
    reply=await r.text()
  }
  const item=firstStory(reply,duration)
  const first=captions.find(c=>c.to>item.from && c.from<item.to)
  let words=captions
  if(!existing.length && first && first.to-first.from>=5 && first.to-first.from<=15 && first.text.length<25){
    const a=piece.from+first.from,b=piece.from+first.to
    const buffer=new AudioBufferSink(video.source.audio[0]!)
    const skip=leadIn(await speechPCM(buffer.buffers(a,b),a,b,signal))
    if(skip)words=captions.map(c=>c===first?{...c,from:c.from+skip}:c)
  }
  const plan=story(words,item)
  let review=''
  let output=plan
  if(inspect){
    const result=await inspect(plan.cues)
    signal.throwIfAborted()
    output={...plan,cues:result.cues}
    review=result.changes.join(', ')
  } else if(!existing.length && (proof || list)){
    tell(t('한국어 자막 교정 중','Proofreading Korean captions'))
    try {
      const result=proofread(plan.cues,await corrections(plan.cues,plan.to-plan.from,signal,list))
      output={...plan,cues:result.cues}
      review=result.changes.join(', ') || t('적용된 교정 없음','No fixes applied')
    } catch(error) {
      signal.throwIfAborted()
      if(list)throw error
      review=t('교정 실패 · 원문 사용','Proofreading failed · original retained')
    }
  }
  const {file}=video
  const from=piece.from+plan.from,to=piece.from+plan.to
  tell(t('장면과 얼굴 분석 중','Framing scenes'))
  const cuts=await scenes(file,from,to,signal)
  let follow:number[]|undefined
  try {follow=await trackFaces(video,from,to,signal,cuts)} catch {signal.throwIfAborted()}
  const insets=await cards(item.title,output,item.keyword)
  signal.throwIfAborted()
  const job=save({clips:[{file,from,to,volume:piece.volume}],insets,background:[],collect:true,to:'short.mp4',
    view:{...original,ratio:'portrait',speed:plan.speed,follow:follow && steady(follow,cuts),output:{edge:1920,fps:0,quality:'2'}}},
    progress=>tell(item.title+' · '+Math.round(progress*100)+'%'))
  signal.addEventListener('abort',job.stop,{once:true})
  const result=await job.done.finally(()=>signal.removeEventListener('abort',job.stop))
  if(!result?.file)throw Error('Export cancelled')
  tell(t('화면과 소리 길이 검사 중','Checking output'))
  const expected=(to-from)/plan.speed
  const black=await checkShort(result.file,expected,signal)
  signal.throwIfAborted()
  download('Seamcut-Short.mp4',result.file)
  tell([item.title,expected.toFixed(2)+'s',plan.speed.toFixed(4)+'×',
    follow?t('얼굴 추적','Face tracking'):t('중앙 구도','Centered'),
    black.length?t('검은 화면 확인 필요 ','Check dark frames ')+black.join(',')+'s':t('검사 완료','Checks passed'),
    review,plan.reviewEnd?t('마지막 문장 확인 필요','Review the last sentence'):''].filter(Boolean).join(' · '))
}
