import {board,type Scene} from './board.ts'
import {compareEdits,type Review} from './quality.ts'

type Translate=(ko:string,en:string)=>string

export function director(original:Review,t:Translate,
  busy:(run:()=>Promise<void>,message:string)=>Promise<unknown>,
  request:(prompt:string,provider:string,index:number,plan:Scene[])=>Promise<unknown>,
  render:(plan:Scene[],cancelled:()=>boolean)=>Promise<Review|undefined>,apply:(plan:Scene[],index:number)=>void){
  const panel=document.createElement('div')
  panel.innerHTML=`
    <h3>${t('AI 편집 감독','AI edit director')}</h3>
    <label>${t('목표 분위기','Mood')} <input id="direct-mood" maxlength="120" placeholder="${t('예: 담담한 일상 다큐','Quiet everyday documentary')}"></label>
    <label>${t('바꿀 장면','Scene to revise')} <select id="direct-scene"></select></label>
    <label><input id="direct-lock" type="checkbox" checked>${t('제목·대본 원문 잠금 · 모션만 변경합니다. 사진이나 영상이 모션을 가릴 수 있습니다.',
      'Lock title and script · Only change motion. Photos or videos may hide it.')}</label>
    <p>${t('현재 AI에 분위기·평가·세 장면 정보와 각 버전 화면 9장을 보냅니다. 최대 2회 수정, 구독 사용량 최대 6회 차감. 채택 전에는 원본을 유지합니다.',
      'Sends mood, feedback, scene details and nine frames per version to the current AI. Up to two rounds and six quota-consuming calls. No changes until accepted.')}</p>
    <button id="direct-run">${t('전송 · 편집안 찾기','Send · Find an edit')}</button>
    <div id="direct-result" role="status"></div>`
  const mood=panel.querySelector<HTMLInputElement>('#direct-mood')!
  const lock=panel.querySelector<HTMLInputElement>('#direct-lock')!
  const target=panel.querySelector('select')!
  const result=panel.querySelector<HTMLElement>('#direct-result')!
  const run=panel.querySelector('button')!
  original.edit.scenes.forEach((s,i)=>target.add(new Option((i+1)+' · '+s.title,String(i))))
  lock.onchange=mood.oninput=target.onchange=()=>{result.replaceChildren();delete result.dataset.done}
  run.onclick=()=>{
    const style=mood.value.trim()
    if(!style)return mood.focus()
    const index=target.selectedIndex
    const locked=lock.checked
    const dialog=panel.closest('dialog')!
    const stop=document.createElement('button')
    stop.textContent=t('현재 요청 후 중지','Stop after current request')
    let stopped=false
    stop.onclick=()=>{stopped=true;stop.disabled=true}
    dialog.append(stop)
    result.replaceChildren()
    delete result.dataset.done
    const status=dialog.querySelector('output')!
    const log=(line:string)=>{
      const entry=document.createElement('p')
      entry.textContent=line
      result.append(entry)
    }
    busy(async()=>{
      let best=original,feedback=''
      for(let n=1;n<=2;n++){
        status.textContent=n+'/2 · '+t('수정 중…','Revising…')
        const instruction=locked?t('제목과 대본을 그대로 복사하고 선택 장면의 모션만 바꾸세요. 분위기 · ',
          'Copy title and script exactly. Change only the chosen motion. Mood · '):t('사실과 언어를 유지하고 선택한 장면만 자연스럽게 수정하세요. 분위기 · ',
          'Preserve facts and language. Revise only the chosen scene naturally. Mood · ')
        const prompt=instruction+style+'\n'+
          best.notes.filter(Boolean).join(' ').slice(0,500)+'\n'+feedback
        const base=best.edit.scenes
        const proposed=board(await request(prompt,best.provider,index,base),1)[0]!
        if(stopped)break
        const old=base[index]!
        const scene=locked?{...original.edit.scenes[index]!,motion:proposed.motion}:proposed
        if(locked && (scene.title!==proposed.title || scene.script!==proposed.script))
          log(t('AI가 바꾼 제목·대본을 제외했습니다.','Discarded AI text changes.'))
        if(old.title===scene.title && old.motion===scene.motion && old.script===scene.script)break
        status.textContent=n+'/2 · '+t('수정본 평가 중…','Reviewing revision…')
        const candidate=await render(base.map((s,i)=>i===index?scene:s),()=>stopped)
        if(stopped || !candidate)break
        status.textContent=n+'/2 · '+t('비교 중…','Comparing…')
        const [choice,reason]=await compareEdits(best,candidate,t,style)
        if(stopped)break
        const win=choice==='after'
        if(win)best=candidate
        feedback=(win?t('수정안 우세','Revision preferred'):choice==='tie'?t('판단 보류','No preference'):t('기존 안 우세','Previous preferred'))+' · '+reason
        log(n+'/2 · '+feedback)
        if(choice==='tie')break
      }
      status.textContent=stopped?t('중지됨 · 원본 유지','Stopped. Original kept.'):t('검토 완료 · 적용 전','Review complete. Not applied.')
      if(!stopped && best!==original){
        const s=best.edit.scenes[index]!
        const old=original.edit.scenes[index]!
        log(t('원본 · ','Original · ')+[old.title,old.script,old.motion].join(' · '))
        log(t('추천 · ','Suggested · ')+[s.title,s.script,s.motion].join(' · '))
        if(!locked)log(t('새로 추가된 사실이나 묘사를 확인하세요.','Check for invented details before applying.'))
        const accept=document.createElement('button')
        accept.id='direct-apply'
        accept.textContent=t('추천안 채택','Apply recommendation')
        accept.onclick=()=>apply(best.edit.scenes,index)
        result.append(accept)
      }else log(t('원본 유지','Keep original'))
      result.dataset.done='true'
    },t('감독 실행 실패 · 원본 유지','Director failed. Original kept.')).finally(()=>stop.remove())
  }
  return panel
}
