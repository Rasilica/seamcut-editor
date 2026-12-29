import {ALL_FORMATS,BlobSource,Input,VideoSampleSink} from 'mediabunny'
import type {Scene} from './board.ts'

async function contactSheet(file:File,times:number[]){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try{
    const track=await input.getPrimaryVideoTrack()
    if(!track)throw Error('Missing video')
    const sink=new VideoSampleSink(track)
    const canvas=document.createElement('canvas')
    canvas.width=1080
    canvas.height=1920
    const ctx=canvas.getContext('2d')!
    for(const [row,start] of times.slice(0,3).entries()){
      for(const [col,fraction] of [.15,.5,.85].entries()){
        const frame=await sink.getSample(start+fraction*(times[row+1]!-start))
        if(!frame)throw Error('Missing sample')
        try{frame.draw(ctx,col*360,row*640,360,640)}finally{frame.close()}
      }
    }
    return canvas
  }finally{input.dispose()}
}

async function evaluateSheet(canvas:HTMLCanvasElement,data:object,provider:string,t:Translate):Promise<unknown>{
  const sheet=canvas.toDataURL('image/jpeg',.82).split(',')[1]
  const response=await fetch('/api/quality',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({sheet,...data,provider,language:t('ko','en')})})
  if(!response.ok)throw Error('Review unavailable')
  return response.json()
}

export async function quality(file:File,times:number[],scenes:Scene[],provider:string,t:Translate){
  const canvas=await contactSheet(file,times)
  const frames=times.slice(1).map((end,i)=>Math.round((end-times[i]!)*24))
  const edit={frames,scenes}
  const notes=await evaluateSheet(canvas,edit,provider,t)
  if(!Array.isArray(notes) || notes.length!==4 || !notes.every(n=>typeof n==='string' && n.length<=240))
    throw Error('Invalid review')
  return {notes:notes as string[],canvas,edit,provider}
}

export type Review=Awaited<ReturnType<typeof quality>>

export async function compareEdits(before:Review,after:Review,t:Translate,mood?:string){
  const pair=document.createElement('canvas')
  pair.width=1728
  pair.height=1536
  const ctx=pair.getContext('2d')!
  ctx.drawImage(before.canvas,0,0,864,1536)
  ctx.drawImage(after.canvas,864,0,864,1536)
  const reply=await evaluateSheet(pair,{before:before.edit,...after.edit,mood},after.provider,t)
  if(!Array.isArray(reply) || reply.length!==2 || !['before','after','tie'].includes(reply[0])
    || typeof reply[1]!=='string' || !reply[1].trim() || reply[1].length>240)throw Error('Invalid comparison')
  return reply as ['before'|'after'|'tie',string]
}

function pairControls(panel:HTMLElement,before:Review,after:Review,t:Translate){
  const send=document.createElement('button')
  send.id='pair-send'
  send.textContent=t('전송 · 두 버전 비교','Send · Compare both edits')
  const hint=document.createElement('p')
  hint.textContent=t('두 버전의 화면 각 9장과 제목·대본·모션·길이를 선택한 AI에 보냅니다. 구독 사용량이 차감됩니다. 추천은 자동 적용되지 않습니다.',
    'Sends nine frames per edit and both sets of titles, scripts, motions and durations to the selected AI. Uses quota. No automatic changes.')
  const result=document.createElement('p')
  result.id='pair-result'
  result.setAttribute('role','status')
  panel.append(hint,send,result)
  send.onclick=async()=>{
    send.disabled=true
    result.textContent=t('비교 중…','Comparing…')
    try{
      const reply=await compareEdits(before,after,t)
      const label=reply[0]==='before'?t('원본 추천','Original preferred'):
        reply[0]==='after'?t('수정본 추천','Revision preferred'):t('판단 보류','No clear preference')
      result.textContent=label+' · '+reply[1]
      result.dataset.choice=reply[0]
    }catch{
      result.textContent=t('비교 실패 · 다시 시도하세요.','Comparison failed. Try again.')
      send.disabled=false
    }
  }
}

type Translate=(ko:string,en:string)=>string
export function offerRecheck(report:Element,approve:HTMLButtonElement,send:HTMLButtonElement,t:Translate){
  const again=document.createElement('button')
  again.id='quality-again'
  again.textContent=t('승인 후 전송 · 수정 전후 비교','Approve and send · Compare reviews')
  again.onclick=()=>{
    if(!approve.disabled)approve.click()
    if(!send.disabled)send.click()
  }
  report.replaceChildren(again)
}

export function repairPanel(current:Review,priorReview:Review|undefined,t:Translate,
  request:(prompt:string,index:number)=>Promise<Scene|undefined>,apply:(scene:Scene,index:number)=>void){
  const {notes,edit:{scenes}}=current
  const previous=priorReview?.notes
  const panel=document.createElement('div')
  const list=document.createElement('ul')
  if(priorReview){
    pairControls(panel,priorReview,current,t)
    const hint=document.createElement('p')
    hint.textContent=t('수정 전후 · 표본 9장의 항목별 지적 비교입니다. 같은 항목이라도 내용이 다를 수 있습니다.',
      'Before and after · Based on nine samples. Findings in the same category may differ.')
    panel.append(hint)
  }
  panel.append(list)
  const labels=[t('호흡','Pacing'),t('장면 반복','Repetition'),t('자막 가독성','Readability'),t('연출','Staging')]
  const compare=document.createElement('div')
  compare.id='fix-compare'
  const send=document.createElement('button')
  send.id='fix-send'
  send.disabled=true
  send.textContent=t('전송 · 선택 장면 수정안 만들기','Send · Suggest scene changes')
  let issue=''
  labels.forEach((label,i)=>{
    const item=document.createElement('li')
    const choice=document.createElement('label')
    const text=notes[i]!.trim()
    const prior=previous?.[i]?.trim()
    const change=!previous?'':prior
      ? (text?t(' · 다시 지적',' · Flagged again'):t(' · 재지적 없음',' · Not flagged again'))
      : (text?t(' · 새 지적',' · Newly flagged'):t(' · 전후 지적 없음',' · Clear in both'))
    choice.textContent=label+change+' · '+(text || t('표본에서 뚜렷한 문제 없음','No clear issue in samples'))
    if(text){
      const radio=document.createElement('input')
      radio.type='radio'
      radio.name='quality-issue'
      radio.style.cssText='display:inline;width:auto'
      radio.onchange=()=>{
        compare.replaceChildren()
        issue=label+' · '+text
        send.disabled=false
      }
      choice.prepend(radio)
    }
    item.append(choice)
    if(prior){
      const before=document.createElement('div')
      before.textContent=t('수정 전 · ','Before · ')+prior
      item.append(before)
    }
    list.append(item)
  })
  if(!list.querySelector('input'))return panel
  const target=document.createElement('select')
  target.id='fix-scene'
  target.setAttribute('aria-label',t('수정할 장면','Scene to revise'))
  scenes.forEach((s,i)=>target.add(new Option((i+1)+' · '+s.title,String(i))))
  target.onchange=()=>compare.replaceChildren()
  const hint=document.createElement('p')
  hint.textContent=t('선택한 평가와 세 장면의 제목·대본·모션만 현재 CLI에 보냅니다. 소재는 교체하지 않습니다.',
    'Sends the selected note and all three titles, scripts and motions to the current CLI. Media stays in place.')
  panel.append(hint,target,send,compare)
  send.onclick=async()=>{
    compare.replaceChildren()
    const index=target.selectedIndex
    const prompt=t('선택 장면만 수정하세요. 기존 사실과 언어를 유지하고 다음 평가와 무관한 내용은 바꾸지 마세요. ',
      'Revise only the selected scene. Preserve facts, language and unrelated details. Address this feedback only. ')+issue
    const revised=await request(prompt,index)
    if(!revised)return
    const describe=(s:Scene)=>[s.title,s.script,s.motion].join(' · ')
    const original=scenes[index]!
    if(describe(original)===describe(revised)){
      compare.textContent=t('변경 사항이 없습니다.','No changes suggested.')
      return
    }
    const before=document.createElement('p'),after=document.createElement('p')
    before.textContent=t('원본 · ','Original · ')+describe(original)
    after.textContent=t('수정안 · ','Suggestion · ')+describe(revised)
    const accept=document.createElement('button'),cancel=document.createElement('button')
    accept.id='fix-apply'
    accept.textContent=t('수정안 채택','Apply suggestion')
    accept.onclick=()=>apply(revised,index)
    cancel.id='fix-discard'
    cancel.textContent=t('원본 유지','Keep original')
    cancel.onclick=()=>compare.replaceChildren()
    compare.append(before,after,accept,cancel)
  }
  return panel
}
