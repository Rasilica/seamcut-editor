import {detectProviders} from './providers.ts'
import {type Review,offerRecheck,quality,repairPanel} from './quality.ts'
import {analyze} from './reference.ts'
import {sameShot,referenceFrames} from './footage.ts'
import {learned,readSamples,type Sample} from './preferences.ts'
import {clock} from 'seamcut-timeline'
import {delivery,spoken,type Delivery,styles,cue,timing,audit,pick} from './direction.ts'
import {paceShots,matchShots,trimShots,searchShots,loadFootage,release,sequence,type Picture,type Footage} from './footage.ts'
import {encode,inspectMovie,download,type Draw} from './studio-film.ts'
import {voiceStyle} from './voice-style.ts'
import {polish,sameNumbers} from './polish.ts'
import {director} from './director.ts'
import { studio3D } from "./solid.ts"
import { board, motions, type Scene } from './board.ts'

type Rig={reference:ReturnType<typeof analyze>|undefined,density:number,mark:number,fade:number,delivery:Delivery[]|undefined,rhythm:boolean,zoom:number,light:number}


function paint(canvas:HTMLCanvasElement, scenes:Scene[], time:number, rig:Rig, times:number[],style:number,images:(Footage|undefined)[],solid?:ReturnType<typeof studio3D>,picture?:Picture) {
  const ctx=canvas.getContext('2d')!
  const i=Math.min(2,times.findLastIndex(x=>x<=time))
  const phase=(time-times[i]!)/(times[i+1]!-times[i]!)
  const scene=scenes[i]!
  ctx.fillStyle='#08131f'
  ctx.fillRect(0,0,720,1280)
  if(!scene) return
  ctx.save()
  ctx.translate(360,475)
  ctx.fillStyle=ctx.strokeStyle=['#55e6c1','#ffbb73','#86bfff'][i]!
  const a=phase*Math.PI*2
  const asset=images[i]
  const image=asset && 'image' in asset?asset.image:picture
  if(image){
    const scale=Math.max(720/image.width,1280/image.height)*(1+phase*(picture || style===6?0:.055))
    ctx.drawImage(image,-image.width*scale/2,165-image.height*scale/2,image.width*scale,image.height*scale)
    const shade=ctx.createLinearGradient(0,65,0,680)
    shade.addColorStop(0,'#0000')
    shade.addColorStop(.55,'#000b')
    shade.addColorStop(1,'#000d')
    ctx.fillStyle=shade
    ctx.fillRect(-360,65,720,740)
  }else if(scene.motion==='knot'||scene.motion==='rings'||scene.motion==='crystal'){
    solid?.draw(ctx,scene.motion,a,rig.zoom,rig.light)
  }else for(let j=0;j<36;j++){
    ctx.globalAlpha=.35+.65*j/35
    if(scene.motion==='orbit'){
      ctx.rotate(Math.PI/18)
      ctx.beginPath()
      ctx.arc(160+70*Math.sin(a+j*.35),0,4+j/3,0,Math.PI*2)
      ctx.fill()
    }else if(scene.motion==='wave'){
      ctx.beginPath()
      for(let x=-360;x<=360;x+=6)
        ctx.lineTo(x,j*7-125+95*Math.sin(a+x/105+j*.08))
      ctx.lineWidth=3
      ctx.stroke()
    }else{
      const h=210+170*Math.sin(a+j*.32)
      ctx.fillRect(j*16-284,-h/2,10,h)
    }
  }
  ctx.globalAlpha=1
  ctx.font='bold 26px sans-serif'
  if(!style && !image)ctx.fillText('0'+(i+1)+'   /   03',-300,-355)
  if(!style && !image)ctx.fillRect(-300,675,600*time/15,5)
  ctx.restore()
  const ref=rig.reference
  if(ref?.tone){
    ctx.fillStyle=ref.tone>0?'#ff982612':'#408aff12'
    ctx.fillRect(0,0,720,1280)
  }
  ctx.save()
  if(ref && ref.band!==undefined){
    ctx.translate(0,[-600,-290,0][ref.band]!)
    ctx.shadowColor='black'
    ctx.shadowBlur=9
  }
  const left=[1,3,4].includes(style)
  const x=left?54:360
  ctx.fillStyle=['white','white','#ffdc45','#f4eddb','#ffe1bf','#c4ffda','white'][style]!
  ctx.textAlign=left?'left':'center'
  ctx.font='bold '+[56,52,72,48,64,60,44][style]+'px '+([3,4].includes(style)?'serif':'sans-serif')
  ctx.fillText(scene.title,x,802+(picture || style===6?0:25*(1-phase)**4),610)
  ctx.fillStyle='white'
  ctx.font='36px sans-serif'
  const caption=cue(scene.script,phase)
  const split=rig.density===2 || (rig.density===0 && rig.rhythm)
  const accent=rig.delivery?.[i]
  const text=accent?spoken(scene.script,phase,accent).text:split?caption.text:scene.script
  const chars=Array.from(text)
  const at=accent?text.indexOf(accent.word):-1
  let offset=0
  for(let y=905;chars.length;y+=48){
    const gap=chars.slice(0,17).lastIndexOf(' ')
    const count=chars.length>16 && gap>=10 ? gap+1 : 16
    const raw=chars.splice(0,count).join('')
    const line=raw.trim()
    ctx.fillText(line,x,y,614)
    if(accent && !rig.mark && at>=0){
      const start=offset+raw.indexOf(line)
      const a=Math.max(0,at-start),b=Math.min(line.length,at+accent.word.length-start)
      if(b>a){
        const width=ctx.measureText(line).width
        const scale=Math.min(1,614/width)
        const origin=left?x:x-width*scale/2
        const before=ctx.measureText(line.slice(0,a)).width
        ctx.save()
        ctx.fillStyle='#ffdc45'
        ctx.fillRect(origin+before*scale,y+6,(ctx.measureText(line.slice(0,b)).width-before)*scale,4)
        ctx.restore()
      }
    }
    offset+=raw.length
  }
  ctx.restore()
  const shade=rig.fade===2 && i<2?Math.max(0,phase-.94)*6:rig.fade===0 && rig.rhythm?caption.shade:0
  if(shade){
    ctx.fillStyle='rgba(0,0,0,'+shade+')'
    ctx.fillRect(0,0,720,1280)
  }
  ctx.textAlign='start'
}

export function creator(t:(ko:string,en:string)=>string,pause:()=>void,insert:(file:File,times:number[])=>Promise<void>) {
  const dialog=document.createElement('dialog')
  dialog.id='creator'
  dialog.setAttribute('aria-label','AI Studio')
  dialog.innerHTML=`
    <button id="close-creator">${t('닫기','Close')}</button>
    <h2>AI Studio · 2D / 3D</h2>
    <div class="desk"><div>
      <canvas width="720" height="1280" aria-label="${t('무음 영상','Silent film')}"></canvas>
      <input type="range" min="0" max="15" step="any" value="0" aria-label="${t('시각','Time')}">
      <button id="watch">${t('무음 미리보기','Silent preview')}</button> 9:16 · 15s
    </div><fieldset>
      <label>${t('영상 아이디어','Film idea')}<textarea maxlength="1200" rows="3"></textarea></label>
      <select aria-label="CLI"><option value="claude">Claude</option><option value="codex">Codex</option></select>
      <button type="button" id="check-cli">${t('연결 진단','Check connection')}</button>
      <span id="cli-state" role="status"></span>
      <a href="${t('../about/ko/','about/')}#ai" target="_blank" rel="noopener">${t('AI 연결 방법','AI setup')}</a>
      <div class="direction">
        <label>${t('편집 스타일','Editing style')} <select id="look"></select></label>
        <button id="quiet-look">${t('실사 추천 · 고정 구도와 담백한 자막','For real footage · steady framing and plain captions')}</button>
        <button id="remember-look">${t('이 브라우저에 스타일 저장','Save style in browser')}</button>
        <label>${t('내 사진 · 영상 (최대 12개)','Photos or videos (up to 12)')}<input type="file" multiple accept="image/*,video/*" id="assets"></label>
        <button id="clear-assets">${t('소재 비우기','Clear media')}</button>
        <label><input id="rhythm" type="checkbox">${t('자연스러운 리듬 · 컷 길이와 자막, 문장 끝 전환 조절','Natural rhythm · pace cuts, captions and sentence endings')}</label>
        <details id="reference"><summary>${t('참고 영상 스타일','Reference style')}</summary>
          <label>${t('기기에서만 분석 · 첫 15초 이내','Analyze locally · first 15s at most')}<input type="file" accept="video/*" id="ref-video"></label>
          <p aria-live="polite" id="ref-info"></p>
          <label><input type="checkbox" disabled id="use-ref">${t('컷·글자 위치·색감 추정값 우선 적용','Override with estimated cuts, text position and tint')}</label>
          <div id="director" hidden>
            <p>${t('선택한 CLI에 영상 아이디어와 아래 지침만 전송합니다. 영상과 현재 대본은 제외합니다.','Send only your film idea and the brief below to the selected CLI. No video or current script.')}</p>
            <p id="director-brief"></p>
            <button id="director-send">${t('전송 · 새 대본 제안받기','Send · Suggest a new script')}</button>
            <div id="proposal" hidden>
              <ol aria-live="polite"></ol>
              <button id="take-script">${t('세 장면 대본·모션 교체','Replace script and motion for all scenes')}</button>
              <button id="skip-script">${t('제안 버리기','Discard suggestion')}</button>
            </div>
          </div>
        </details>
        <details id="personal"><summary>${t('내 편집 습관','My editing preferences')} <span id="sample-count"></span></summary>
          <label>${t('자막 표시','Captions')} <select id="density"><option>${t('리듬에 맞춤','Follow rhythm')}</option><option>${t('한 번에','Full line')}</option><option>${t('긴 문장 나누기','Split long lines')}</option></select></label>
          <label>${t('AI 강조','AI emphasis')} <select id="mark"><option>${t('밑줄','Underline')}</option><option>${t('타이밍만','Timing only')}</option></select></label>
          <label>${t('화면 어둡게','Dim')} <select id="fade"><option>${t('리듬에 맞춤','Follow rhythm')}</option><option>${t('끄기','Off')}</option><option>${t('두 컷 모두','Both cuts')}</option></select></label>
          <p>${t('직접 선택한 최근 5개 편집의 컷 시점과 설정만 이 브라우저에 저장해 다음 새 대본에 적용합니다. AI 자막 연출 중에는 AI 타이밍이 우선합니다.','Only cut times and settings from your last five examples are saved here for new drafts. AI caption delivery takes priority.')}</p>
          <button id="learn">${t('이 편집에서 배우기','Learn from this edit')}</button>
          <button id="forget-samples">${t('학습 기록 삭제','Clear examples')}</button>
        </details>
        <button id="pace-shots"></button>
        <label><input id="fx" type="checkbox">${t('저장할 때 컷 효과음 추가 · 미리보기는 무음','Cut sounds on export · preview stays silent')}</label>
        <button id="trim-shots">${t('내 영상 구간 자동 선택','Auto-select video ranges')}</button>
        <details><summary>${t('AI로 대본과 소재 맞추기','Match media to script')}</summary>
          <p>${t('선택한 CLI 서비스에 모든 소재의 축소 화면(파일당 최대 5장)과 세 장면 대본을 전송합니다. 사용량이 차감됩니다. 매칭되지 않은 장면은 모션으로 표시합니다.','Send thumbnails of all media (up to 5 per file) and three scenes to the selected CLI service. Uses quota. Unmatched scenes use motion.')}</p>
          <button id="match-shots">${t('전송 · AI 장면 선택','Send · Match scenes')}</button>
          <p>${t('재검토 시 현재 편집 화면 9장도 함께 전송합니다. 더 적합한 후보가 있으면 해당 장면만 교체합니다.','Review also sends 9 edited frames. Only scenes with better matches are replaced.')}</p>
          <button id="review-shots">${t('전송 · 재검토 후 자동 교체','Send · Review and replace')}</button>
          <button id="undo-review">${t('교체 전으로','Undo replacements')}</button>
          <button id="reset-shots">${t('기본 배치 복원','Restore default order')}</button>
        </details>
        <details id="stock-search"><summary>${t('Pexels 실사 영상 검색','Find videos on Pexels')}</summary>
          <p>${t('검색어 3개만 Pexels에 전송합니다. 성공하면 기존 소재를 교체합니다. 서버에 PEXELS_API_KEY가 필요합니다.','Only these three terms go to Pexels. Success replaces current media. Requires PEXELS_API_KEY on the server.')}</p>
          ${[1,2,3].map(n=>`<label>${t('검색어','Query')} ${n}<input maxlength="80"></label>`).join('')}
          <button id="find-stock">${t('전송 · 검색하고 구간 선택','Send · Search and select ranges')}</button>
        </details>
        <p id="checks"></p>
      </div>
      <button id="draft">${t('전송 · 3장면 생성','Send · Create 3 scenes')}</button>
      <p>${t('생성 시 아이디어를, 다시 만들 때는 현재 3장면도 선택한 서비스에 전송합니다. 구독 사용량이 차감됩니다.','Generation sends your idea. Regeneration also sends all three scenes to the selected service. Uses quota.')}</p>
      <div id="versions" hidden>
        <button id="previous-board">← ${t('이전 버전','Previous')}</button>
        <button id="next-board">${t('다음 버전','Next')} →</button>
        <p>${t('미리보기에서 수정할 부분을 누르거나 시각과 항목을 선택하세요.','Click the preview or choose a time and target.')}</p>
        <label><span id="shot-time"></span>
          <select id="target">
            <option value="motion">${t('모션','Motion')}</option>
            <option value="title">${t('제목','Title')}</option>
            <option value="script">${t('대본','Script')}</option>
          </select>
        </label>
        <label>${t('수정 요청','Revision')}<input id="revision" maxlength="400"></label>
        <p>${t('수정 요청과 시각, 현재 세 장면을 선택한 서비스에 보냅니다.','Sends your note, time and three scenes to the selected service.')}</p>
        <button id="revise">${t('전송 · 선택 항목만 수정','Send · Revise selection')}</button>
        <p>${t('세 장면 정보를 선택한 AI에 보내 현재 장면의 광고투를 줄입니다. 구독 사용량이 차감됩니다.','Sends three scenes to the selected AI to soften promotional language in the current line. Uses quota.')}</p>
        <details id="voice"></details>
        <button id="natural">${t('전송 · 자연스러운 말투 제안','Send · Suggest conversational wording')}</button>
        <div id="natural-result" hidden aria-live="polite">
          <p></p><b></b>
          <p>${t('이름과 사실, 의미가 그대로인지 확인하세요.','Check names, facts and meaning.')}</p>
          <button id="natural-take">${t('대본 한 줄 적용','Apply line')}</button>
          <button id="natural-skip">${t('원문 유지','Keep original')}</button>
        </div>
      </div>
      <div id="shots"></div>
      <details id="delivery"><summary>${t('AI 자막 말투와 강조','AI caption delivery')}</summary>
        <p>${t('선택한 서비스에 대본 세 줄만 보냅니다. 구독 사용량이 차감됩니다.','Sends only three script lines to the selected service. Uses quota.')}</p>
        <button id="accent"></button>
        <span id="accent-words"></span>
      </details>
      <div id="rig" hidden>
        <label>${t('3D 카메라 확대','3D camera zoom')}<input type="range" min="75" max="120" value="100"></label>
        <label>${t('조명 방향','Light direction')}<input type="range" min="-6" max="6" value="3"></label>
      </div>
      <button id="approve">${t('장면 승인','Approve scenes')}</button>
      <button id="movie" class="main">${t('무음 MP4 저장','Save silent MP4')}</button>
      <button id="insert-film">${t('MP4 저장 + 타임라인 추가','Save MP4 + add to timeline')}</button>
      <p>${t('프로젝트 복원 시 저장한 MP4를 다시 연결하세요.','Keep the MP4 to relink when restoring the project.')}</p>
      <p>${t('승인 후 선택한 AI에 완성본 9장과 세 장면의 제목·대본·모션·길이를 보냅니다. 구독 사용량이 차감됩니다.','After approval, send nine rendered frames, titles, scripts, motions and durations to the selected AI. Uses quota.')}</p>
      <button id="quality-send" disabled>${t('전송 · AI 편집 품질 평가','Send · Review edit quality')}</button>
      <div aria-live="polite" id="quality-report"></div>
    </fieldset></div><output role="status"></output>`
  document.body.append(dialog)
  const button=(id:string)=>dialog.querySelector<HTMLButtonElement>('#'+id)!
  const canvas=dialog.querySelector('canvas')!, seek=dialog.querySelector('input')!
  const input=dialog.querySelector('textarea')!, status=dialog.querySelector('output')!
  const shots=dialog.querySelector<HTMLElement>('#shots')!
  const field=dialog.querySelector('fieldset')!
  const rig=dialog.querySelector<HTMLElement>('#rig')!
  const zoom=rig.querySelector('input')!, light=rig.querySelectorAll('input')[1]!
  const versions=dialog.querySelector<HTMLElement>('#versions')!
  const target=dialog.querySelector<HTMLSelectElement>('#target')!
  const note=dialog.querySelector<HTMLInputElement>('#revision')!
  const look=dialog.querySelector<HTMLSelectElement>('#look')!
  styles.forEach(name=>look.add(new Option(name,name)))
  const assets=dialog.querySelector<HTMLInputElement>('#assets')!
  const rhythm=dialog.querySelector<HTMLInputElement>('#rhythm')!
  const fx=dialog.querySelector<HTMLInputElement>('#fx')!
  let previousReview:Review|undefined
  const report=dialog.querySelector('#quality-report')!
  const checks=dialog.querySelector<HTMLElement>('#checks')!
  const preference='seamcut.studio.look.v1'
  try {
    const saved=localStorage.getItem(preference)
    if(saved && styles.includes(saved))look.value=saved
  } catch {button('remember-look').disabled=true}
  const queries=Array.from(dialog.querySelectorAll<HTMLInputElement>('#stock-search input'))
  let stock=false,trimKey='',layoutKey=''
  let media:Footage[]=[]
  let times=[0,5,10,15]
  let images:(Footage|undefined)[]=[]
  let prior:{images:typeof images,key:string}|undefined
  const current=()=>Math.min(2,times.findLastIndex(x=>x<=+seek.value))
  const sampleKey='seamcut.studio.samples.v1'
  const density=dialog.querySelector<HTMLSelectElement>('#density')!
  const mark=dialog.querySelector<HTMLSelectElement>('#mark')!
  const fade=dialog.querySelector<HTMLSelectElement>('#fade')!
  const options=()=>({density:density.selectedIndex,mark:mark.selectedIndex,fade:fade.selectedIndex,rhythm:rhythm.checked})
  let custom:number[]|undefined
  const samples=()=>{
    try{return readSamples(localStorage.getItem(sampleKey))}catch{return []}
  }
  const count=()=>{
    const n=samples().length
    dialog.querySelector('#sample-count')!.textContent=n?n+'/5':''
    button('forget-samples').disabled=!n
  }
  count()
  function applyOptions(value:ReturnType<typeof options>,cuts?:number[]){
    density.selectedIndex=value.density
    mark.selectedIndex=value.mark
    fade.selectedIndex=value.fade
    rhythm.checked=value.rhythm
    custom=cuts
    paced=undefined
  }
  const snapshot=()=>({scenes,settings:options(),custom,idea:input.value,zoom:zoom.value,light:light.value,time:+seek.value})
  type Version=ReturnType<typeof snapshot>
  let past:Version[]=[], future:Version[]=[]
  let cache:{key:string,file:File}|undefined
  let solid:ReturnType<typeof studio3D>|undefined
  let accents:{lines:string[],plan:Delivery[]}|undefined
  const accent=button('accent')
  let estimate:ReturnType<typeof analyze>|undefined
  const useRef=dialog.querySelector<HTMLInputElement>('#use-ref')!
  const active=()=>useRef.checked?estimate:undefined
  const draw:Draw=(target,time,picture)=>{
    if(!rig.hidden && !solid) solid=studio3D()
    paint(target,scenes,time,{reference:active(),delivery:accents?.plan,...options(),zoom:+zoom.value/100,light:+light.value},times,look.selectedIndex,images,solid,picture)
  }
  let scenes:Scene[]=[], animation=0
  let revision=0
  let decoding:Promise<unknown>=Promise.resolve()
  const stop=()=>{
    revision++
    cancelAnimationFrame(animation)
    animation=0
    button('watch').textContent=t('무음 미리보기','Silent preview')
  }
  const show=async(time:number)=>{
    const token=++revision
    seek.value=String(time)
    dialog.querySelector('#shot-time')!.textContent=t('장면 ','Scene ')+(current()+1)+' · '+clock(time,2)+' '
    const i=current(),asset=images[i]
    const video=asset && 'video' in asset?asset.video:undefined
    try {
      // Coalesce rapid scrubs before opening another decoder.
      const pending=video?decoding.then(()=>token===revision?video.sink.getCanvas(video.at(time-times[i]!)):null):null
      if(pending)decoding=pending.catch(()=>null)
      const frame=pending?await pending:null
      if(token!==revision)return false
      if(video && !frame)throw Error()
      draw(canvas,time,frame?.canvas)
    } catch {
      if(token!==revision)return false
      canvas.width=720
      stop()
      status.textContent=video?t('영상 프레임을 읽을 수 없습니다.','Cannot read video frame.'):t('3D에는 WebGL 2가 필요합니다. 2D 모션을 선택할 수 있습니다.','3D requires WebGL 2. Choose a 2D motion instead.')
      button('approve').disabled=button('quality-send').disabled=button('movie').disabled=button('insert-film').disabled=true
      return false
    }
    return true
  }
  canvas.onclick=e=>{
    if(!scenes.length || field.disabled) return
    stop()
    const y=e.offsetY/canvas.clientHeight
    target.value=y<.6?'motion':y<.68?'title':'script'
    note.focus()
  }
  seek.oninput=()=>{stop();show(+seek.value)}
  button('watch').onclick=()=>{
    if(animation) return stop()
    const start=performance.now()-(+seek.value>=15?0:+seek.value)*1000
    button('watch').textContent=t('일시정지','Pause')
    const tick=async()=>{
      const time=Math.min(15,(performance.now()-start)/1000)
      if(!await show(time)) return
      if(time<15) animation=requestAnimationFrame(tick)
      else stop()
    }
    animation=requestAnimationFrame(tick)
  }
  let fixedShots=new WeakMap<Scene[],typeof images>()
  let paced:{cuts:number[],key:string,images:typeof images}|undefined
  const pace=button('pace-shots')
  function clearReport(){previousReview=undefined;report.replaceChildren()}
  const review=(edited=false,keep=false)=>{
    clearReport()
    if(edited) future=[]
    discard()
    if(accents?.lines.some((line,i)=>line!==scenes[i]?.script))accents=undefined
    accent.disabled=scenes.length!==3 || scenes.some(s=>!s.script.trim())
    accent.textContent=accents?t('기본 자막 복원','Restore captions'):t('전송 · 강조와 여백 맞추기','Send · Adjust emphasis and pauses')
    dialog.querySelector('#accent-words')!.textContent=accents?.plan.map(a=>a.word).join(' · ')??''
    const base=timing(scenes,look.selectedIndex)
    times=custom??(rhythm.checked?timing(scenes,look.selectedIndex,true):base)
    button('learn').disabled=scenes.length!==3 || scenes.some(s=>!s.script.trim())
    const indices=stock?scenes.map((_,i)=>i):pick(media.map(m=>m.name),scenes)
    layoutKey=JSON.stringify([indices,base,scenes.map(s=>[s.title,s.script])])
    button('review-shots').disabled=button('match-shots').disabled=!scenes.length || !media.length
    if(keep && media.length && fixedShots.has(scenes)){images=fixedShots.get(scenes)!;trimKey=layoutKey;prior=undefined}
    if(trimKey!==layoutKey){prior=undefined;images=indices.map(i=>media[i]);trimKey=''}
    if(paced && (paced.key!==layoutKey || paced.images.some((m,i)=>m!==images[i])))paced=undefined
    if(paced)times=paced.cuts
    times=active()?.cuts??times
    pace.disabled=!!active()?.cuts || !scenes.length || !images.slice(0,2).some(m=>m && 'video' in m)
    pace.textContent=paced?t('컷 시점 복원','Restore cut times'):t('움직임·소리로 컷 맞추기','Time cuts to motion and pauses')
    button('undo-review').disabled=!prior
    button('reset-shots').disabled=!trimKey
    button('trim-shots').disabled=!images.some(m=>m && 'video' in m)
    button('find-stock').disabled=!scenes.length
    queries.forEach((q,i)=>{q.placeholder=scenes[i]?.title??''})
    checks.textContent=[...images.map((m,i)=>(i+1)+' · '+(m?.name??scenes[i]!.motion)+(m && 'video' in m?' @ '+m.video.offset.toFixed(2)+'s':'')),...audit(scenes,images.map(m=>m?images.findIndex(other=>sameShot(m,other)):-1))].join(' / ')
    button('movie').textContent=fx.checked?t('효과음 MP4 저장','Save MP4 with sound'):t('무음 MP4 저장','Save silent MP4')
    shots.querySelectorAll('strong').forEach((el,i)=>el.textContent=span(i))
    versions.hidden=!scenes.length
    button('previous-board').disabled=!past.length
    button('next-board').disabled=!future.length
    rig.hidden=!scenes.some((s,i)=>!images[i] && motions.indexOf(s.motion)>=3)
    button('insert-film').disabled=button('quality-send').disabled=button('movie').disabled=true
    button('approve').disabled=!scenes.length
    button('watch').disabled=seek.disabled=!scenes.length
    status.textContent=''
  }
  const span=(i:number)=>clock(times[i]!,2)+'–'+clock(times[i+1]!,2)
  const refVideo=dialog.querySelector<HTMLInputElement>('#ref-video')!
  const brief=dialog.querySelector<HTMLElement>('#director-brief')!
  const proposal=dialog.querySelector<HTMLElement>('#proposal')!
  const providerSelect=dialog.querySelector('select')!
  const natural=dialog.querySelector<HTMLElement>('#natural-result')!
  function clearNatural(){
    natural.hidden=true
    button('natural-take').onclick=null
  }
  const voice=voiceStyle(dialog.querySelector<HTMLElement>('#voice')!,t,clearNatural)
  button('natural-skip').onclick=()=>{clearNatural();button('natural').focus()}
  button('natural').onclick=()=>busy(async()=>{
    clearNatural()
    const i=current(),source=scenes[i]!.script
    const prompt=t('이 장면의 대본 한 줄만 평소 말투로 다듬으세요. 광고 문구, 과장, 상투어를 빼세요. 원래 언어와 말높임, 이름, 숫자, 부정과 조건을 유지하세요. 사실이나 경험을 지어내지 마세요. 이미 자연스러우면 그대로 두세요.',
      'Rewrite only this line as everyday speech. Remove hype, slogans and clichés. Keep language, register, names, numbers, negation and conditions. Invent no facts or experiences. Leave natural lines unchanged.')
    const next=board(await requestBoard(prompt+voice(),providerSelect.value,i),1)[0]!.script.trim()
    if(!sameNumbers(source,next)){status.textContent=t('숫자가 달라 제안을 제외했습니다.','Discarded a suggestion with changed numbers.');return}
    if(source.trim()===next){status.textContent=t('변경 제안 없음','No change suggested');return}
    natural.querySelector('p')!.textContent=t('장면 ','Scene ')+(i+1)+' · '+source
    natural.querySelector('b')!.textContent=next
    natural.hidden=false
    status.textContent=t('말투 제안 준비 완료 · 적용 전','Wording ready. Not applied.')
    button('natural-take').onclick=()=>{
      adopt(scenes.map((s,j)=>i===j?{...s,script:next}:s),i,true)
      shots.children[i]?.querySelectorAll('input')[1]?.focus()
    }
  },t('말투 제안 실패 · 세 장면과 AI 연결을 확인하세요.','Suggestion failed. Check all scenes and AI connection.'))
  function discard(){
    clearNatural()
    proposal.hidden=true
    proposal.querySelector('ol')!.replaceChildren()
    button('take-script').onclick=null
  }
  providerSelect.onchange=()=>{clearReport();discard()}
  input.oninput=button('skip-script').onclick=discard
  button('director-send').onclick=()=>{
    if(!input.value.trim())return input.focus()
    const prompt=input.value+'\n'+brief.textContent
    if(prompt.length>1200){
      status.textContent=t('아이디어를 줄여 주세요. 지침 포함 최대 1,200자입니다.','Shorten the idea. Maximum 1,200 characters including the brief.')
      return
    }
    discard()
    busy(async()=>{
      const plan=board(await requestBoard(prompt,providerSelect.value,null))
      proposal.querySelector('ol')!.replaceChildren(...plan.map(scene=>{
        const item=document.createElement('li')
        item.textContent=scene.title+' · '+scene.script+' · '+scene.motion
        return item
      }))
      proposal.hidden=false
      status.textContent=t('제안 준비 완료 · 적용 전입니다.','Suggestion ready. Not applied yet.')
      button('take-script').onclick=()=>adopt(plan)
    },t('제안 실패 · 기존 대본 유지','Suggestion failed. Current script kept.'))
  }
  function adopt(plan:Scene[],index?:number,local=false){
    stop()
    if(scenes.length)past=[...past.slice(-19),snapshot()]
    if(index===undefined){accents=undefined;paced=undefined}
    else {fixedShots.set(scenes,images);fixedShots.set(plan,images)}
    scenes=plan
    if(!local)note.value=''
    review(true,index!==undefined)
    list(local)
    show(times[index??0]!)
  }
  refVideo.onchange=()=>busy(async()=>{
    const file=refVideo.files?.[0]
    refVideo.value=''
    if(!file)return
    const value=analyze(await referenceFrames(file))
    const {cuts,band,tone}=value
    const info=[
      cuts?cuts.slice(1,3).join('s / ')+'s':t('기존 컷 유지','Keep cuts'),
      band===undefined?t('위치 유지','Keep position'):t('글자 ','Text ')+[t('상단','top'),t('중앙','middle'),t('하단','bottom')][band],
      tone===0?t('색 유지','Keep color'):tone>0?t('따뜻하게','Warm'):t('차갑게','Cool')
    ]
    if(useRef.checked){useRef.checked=false;review();await show(+seek.value)}
    discard()
    const {focus,lettering}=value.opening
    const side=focus===undefined?'':[t('왼쪽','left'),t('중앙','center'),t('오른쪽','right')][focus]
    brief.textContent=[
      ...info,
      cuts?t('첫 컷 안에 핵심을 보여 주세요.','Reveal the hook before the first cut.'):t('구체적인 장면으로 시작하세요.','Open with a concrete detail.'),
      side?t('도입부 움직임 집중 위치는 '+side+'입니다. 그쪽 동작에 주목하게 해 주세요.','Opening motion peaks at the '+side+'. Draw attention to that action.'):t('도입부 움직임 집중 위치 불명','No clear opening motion focus'),
      t('글자 추정 비율 ','Estimated lettering frequency ')+lettering+'%',
      lettering>=50?t('짧은 구어체 자막으로 이어 주세요.','Use short conversational captions throughout.'):t('핵심 단어 위주로 간결하게 쓰세요.','Keep captions sparse and keyword-led.')
    ].join(' · ')
    dialog.querySelector<HTMLElement>('#director')!.hidden=false
    estimate=value
    useRef.disabled=!cuts && band===undefined && !tone
    dialog.querySelector('#ref-info')!.textContent=info.join(' · ')
    status.textContent=''
  },t('분석 실패 · 1초 이상 영상을 선택하세요. 이전 설정 유지','Analysis failed. Choose at least one second. Previous settings kept.'))
  useRef.onchange=()=>{stop();review();show(+seek.value)}
  accent.onclick=()=>busy(async()=>{
    if(accents)accents=undefined
    else{
      const lines=scenes.map(s=>s.script)
      const provider=dialog.querySelector('select')!.value
      const response=await fetch('/api/delivery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider,lines})})
      if(!response.ok)throw Error('Delivery failed')
      accents={lines,plan:delivery(lines,await response.json())}
    }
    review()
    await show(+seek.value)
  },t('강조 분석 실패 · 기존 자막 유지','Analysis failed. Kept existing captions.'))
  pace.onclick=()=>busy(async()=>{
    if(paced){paced=undefined;review();await show(+seek.value);return}
    const {cuts,audio}=await paceShots(images,times)
    if(cuts.every((v,i)=>v===times[i])){
      status.textContent=t('더 적합한 지점이 없어 기존 컷을 유지합니다.','Kept current cuts. No better point found.')
      return
    }
    paced={cuts,key:layoutKey,images}
    review()
    await show(+seek.value)
    status.textContent=audio?t('소리 쉼·움직임 반영','Used pauses and motion'):t('움직임 반영','Used motion')
  },t('분석 실패 · 기존 컷 유지','Analysis failed. Kept current cuts.'))
  button('learn').onclick=()=>{
    const sample:Sample={...options(),first:Math.round(times[1]!*24),second:Math.round(times[2]!*24)}
    try{
      localStorage.setItem(sampleKey,JSON.stringify([...samples().slice(-4),sample]))
      count()
      status.textContent=t('다음 새 대본부터 적용합니다.','Applies to your next new draft.')
    }catch{status.textContent=t('학습 기록 저장 실패','Could not save example')}
  }
  button('forget-samples').onclick=()=>{
    try{
      localStorage.removeItem(sampleKey)
      count()
      status.textContent=t('학습 기록 삭제됨 · 현재 편집 유지','Examples cleared. Current edit kept.')
    }catch{status.textContent=t('학습 기록 삭제 실패','Could not clear examples')}
  }
  button('quiet-look').onclick=()=>{
    look.value='Minimal'
    applyOptions({density:2,mark:1,fade:1,rhythm:true})
    stop();review();show(+seek.value)
    if(!media.length) status.textContent=t('내 사진이나 영상을 추가하면 기본 그래픽 대신 사용합니다.','Add your photos or footage to replace the graphics.')
  }
  rhythm.onchange=look.onchange=()=>{custom=undefined; paced=undefined;stop();review();show(+seek.value)}
  density.onchange=mark.onchange=fade.onchange=fx.onchange=()=>{stop();review();show(+seek.value)}
  button('remember-look').onclick=()=>{
    try {localStorage.setItem(preference,look.value);status.textContent=t('스타일 저장됨','Style saved')}
    catch {status.textContent=t('스타일 저장 실패','Could not save style')}
  }
  function replaceMedia(next:Footage[],selected=false){
    fixedShots=new WeakMap()
    stock=selected
    trimKey=''
    media.forEach(release)
    media=next
    cache=undefined
    assets.value=''
    stop()
    review()
    show(+seek.value)
    if(!scenes.length)checks.textContent=media.map(m=>m.name).join(', ')
  }
  assets.onchange=()=>busy(async()=>replaceMedia(await loadFootage(Array.from(assets.files??[]))),t('소재를 확인하세요. 최대 12개입니다.','Check media. Maximum 12 files.'))
  button('reset-shots').onclick=()=>{stop();trimKey='';cache=undefined;review();show(+seek.value)}
  button('undo-review').onclick=()=>{
    if(!prior)return
    stop()
    images=prior.images
    trimKey=prior.key
    prior=cache=undefined
    review()
    show(+seek.value)
  }
  button('review-shots').onclick=()=>busy(async()=>{
    const selected=await matchShots(media,times,board(scenes),dialog.querySelector('select')!.value,{images,draw})
    const changed=selected.flatMap((m,i)=>sameShot(m,images[i])?[]:[i])
    if(changed.some(i=>selected.some((m,j)=>i!==j && sameShot(m,selected[i])))){
      status.textContent=t('중복 구간 제안 · 기존 배치를 유지합니다.','Duplicate shot suggested. Kept previous selection.')
      return
    }
    if(!changed.length){
      status.textContent=t('교체할 장면이 없습니다.','No replacements needed.')
      return
    }
    prior={images,key:trimKey}
    images=images.map((m,i)=>changed.includes(i)?selected[i]:m)
    trimKey=layoutKey
    cache=undefined
    review()
    await show(times[changed[0]!]!)
    status.textContent=t('교체한 장면 ','Replaced scenes ')+changed.map(i=>i+1).join(', ')
  },t('재검토 실패 · 기존 배치를 유지합니다.','Review failed. Kept previous selection.'))
  button('match-shots').onclick=()=>busy(async()=>{
    const selected=await matchShots(media,times,board(scenes),dialog.querySelector('select')!.value)
    prior=undefined
    images=selected
    trimKey=layoutKey
    cache=undefined
    review()
    await show(+seek.value)
  },t('매칭 실패 또는 일치 없음 · 기존 배치를 유지합니다.','No match or request failed. Kept previous selection.'))
  const trimFailure=t('구간 선택 실패 · 기존 소재를 유지합니다.','Range selection failed. Kept previous media.')
  button('trim-shots').onclick=()=>busy(async()=>{
    const selected=await trimShots(images,times)
    trimKey=layoutKey
    prior=undefined
    images=selected
    cache=undefined
    review()
    await show(+seek.value)
  },trimFailure)
  button('find-stock').onclick=()=>busy(async()=>{
    const topics=queries.map(q=>q.value.trim())
    if(topics.some(x=>!x)){status.textContent=t('검색어를 채워 주세요.','Fill in all queries.');return}
    let found:Footage[]
    try {found=await searchShots(topics)} catch(error){
      status.textContent=error instanceof Error && error.message==='503'
        ?t('로컬 서버에 PEXELS_API_KEY가 필요합니다.','Set PEXELS_API_KEY on the local server.')
        :t('검색 실패 · 검색어나 연결을 확인하세요.','Search failed. Check queries or connection.')
      return
    }
    let selected
    try {selected=await trimShots(found,times)} catch(error){found.forEach(release);throw error}
    replaceMedia(found,true)
    trimKey=layoutKey
    prior=undefined
    images=selected
    review()
    await show(+seek.value)
  },trimFailure)
  button('clear-assets').onclick=()=>replaceMedia([])
  function restore(back:boolean){
    const version=(back?past:future).at(-1)
    if(!version) return
    stop()
    past=back?past.slice(0,-1):[...past,snapshot()]
    future=back?[...future,snapshot()]:future.slice(0,-1)
    applyOptions(version.settings,version.custom)
    scenes=version.scenes
    input.value=version.idea
    zoom.value=version.zoom
    light.value=version.light
    note.value=''
    review(false,true)
    list()
    show(version.time)
  }
  button('previous-board').onclick=()=>restore(true)
  button('next-board').onclick=()=>restore(false)
  rig.oninput=()=>{stop();review(true);show(+seek.value)}
  function list(keepQueries=false){
    if(!keepQueries)queries.forEach((q,i)=>{q.value=scenes[i]?.title??''})
    shots.replaceChildren(...scenes.map((s,i)=>{
      const row=document.createElement('div')
      row.innerHTML=`<strong>${span(i)}</strong>
        <input maxlength="20" aria-label="${t('제목','Title')} ${i+1}">
        <input maxlength="60" aria-label="${t('대본','Script')} ${i+1}">
        <select aria-label="${t('모션','Motion')} ${i+1}"></select>
        <button>${t('전송 · 다시 만들기','Send · Regenerate')} ${i+1}</button>`
      const title=row.querySelector('input')!, script=row.querySelectorAll('input')[1]!
      const motion=row.querySelector('select')!
      motions.forEach((name,j)=>motion.add(new Option((j<3?'2D':'3D')+' · '+name,name)))
      motion.value=s.motion
      title.value=s.title
      script.value=s.script
      const suggestion=document.createElement('button')
      suggestion.className='polish'
      const suggest=()=>{
        const next=polish(script.value)
        suggestion.hidden=next===script.value
        suggestion.textContent=t('다듬기 적용 · ','Apply wording · ')+next
      }
      suggestion.onclick=()=>{
        const next=polish(script.value)
        if(next===script.value)return
        const plan=scenes.map((item,j)=>i===j?{...item,script:next}:item)
        adopt(plan,i,true)
        shots.children[i]?.querySelectorAll('input')[1]?.focus()
      }
      row.append(suggestion)
      suggest()
      row.oninput=()=>{
        suggest()
        if(queries[i]!.value===scenes[i]!.title)queries[i]!.value=title.value
        scenes=scenes.map((item,j)=>j===i?{...item,motion:motions[motion.selectedIndex]!,title:title.value,script:script.value}:item)
        review(true)
        stop()
        show(times[i]!)
      }
      row.querySelector('button')!.onclick=()=>generate(i)
      return row
    }))
  }
  async function busy<T>(action:()=>Promise<T>,failure:string){
    stop()
    seek.disabled=button('watch').disabled=true
    field.disabled=button('close-creator').disabled=true
    status.textContent=t('작업 중…','Working…')
    try {return await action()} catch {status.textContent=failure}
    finally {seek.disabled=button('watch').disabled=!scenes.length;field.disabled=button('close-creator').disabled=false}
  }
  button('revise').onclick=()=>{
    if(!note.value.trim()) return note.focus()
    generate(current(),target.value as keyof Scene)
  }
  async function requestBoard(prompt:string,provider:string,index:number|null,plan=scenes){
    const payload={prompt,provider,replace:index,scenes:index===null?undefined:board(plan)}
    const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    if(!response.ok) throw Error()
    return response.json()
  }
  function generate(index:number|null,part?:keyof Scene){
    if(!part && !input.value.trim()) return input.focus()
    const provider=dialog.querySelector('select')!.value
    return busy(async()=>{
      const before=snapshot()
      const prompt=part?`Edit only ${part} at ${seek.value}s: ${note.value.trim()}`:input.value
      const data=await requestBoard(prompt,provider,index)
      if(index===null){
        scenes=board(data)
        const profile=learned(samples())
        if(profile)applyOptions(profile,[0,profile.first/24,profile.second/24,15])
        else if(custom)applyOptions({density:0,mark:0,fade:0,rhythm:false})
        accents=undefined
        paced=undefined
      }
      else {
        const replacement=board(data,1)[0]!
        scenes=scenes.map((s,i)=>i!==index?s:part?{...s,[part]:replacement[part]}:replacement)
      }
      if(before.scenes.length) past=[...past.slice(-19),before]
      note.value=''
      review(true)
      list()
      status.textContent=index===null && custom?t('내 편집 습관 적용 · 대본을 확인하세요.','Preferences applied. Review your script.'):t('대본을 확인하고 승인하세요.','Review the script before approval.')
      show(part?before.time:times[index??0]!)
    },t('생성 실패 · 대본, 로컬 서버 --studio 옵션과 CLI 로그인을 확인하세요.','Generation failed. Check script, local --studio option and CLI login.'))
  }
  async function renderCandidate(plan:Scene[],cancelled:()=>boolean){
    const style=look.selectedIndex
    const sameText=plan.every((s,i)=>s.title===scenes[i]?.title && s.script===scenes[i]?.script)
    const cuts=sameText?times:active()?.cuts??custom??timing(plan,style,rhythm.checked)
    const delivery=accents?.lines.every((line,i)=>line===plan[i]?.script)?accents.plan:undefined
    if(!solid && plan.some((s,i)=>!images[i] && motions.indexOf(s.motion)>=3))solid=studio3D()
    const settings={reference:active(),delivery,...options(),zoom:+zoom.value/100,light:+light.value}
    const render:Draw=(target,time,picture)=>paint(target,plan,time,settings,cuts,style,images,solid,picture)
    const file=await encode(render,sequence(images,cuts),()=>{})
    await inspectMovie(file,cuts,false,images,render)
    if(cancelled())return
    return quality(file,cuts,plan,providerSelect.value,t)
  }
  button('draft').onclick=()=>generate(null)
  button('approve').onclick=()=>{
    try {board(scenes)} catch {status.textContent=t('제목과 대본을 채워 주세요.','Fill all titles and scripts.');return}
    button('insert-film').disabled=button('quality-send').disabled=button('movie').disabled=false
    button('approve').disabled=true
    status.textContent=t('승인 완료','Approved')
  }
  for(const id of ['movie','insert-film','quality-send']) button(id).onclick=()=>busy(async()=>{
    board(scenes)
    const key=JSON.stringify([scenes,zoom.value,light.value,look.value,options(),fx.checked,trimKey,times,active(),accents?.plan])
    if(cache?.key!==key){
      const file=await encode(draw,sequence(images,times),n=>status.textContent=n+' / 15s',fx.checked?times:undefined)
      status.textContent=t('세 장면 검사 중…','Checking three scenes…')
      try {await inspectMovie(file,times,fx.checked,images,draw)} catch {
        status.textContent=t('영상 검사 실패 · 길이, 해상도, 오디오 또는 장면을 확인하세요.','Check failed. Verify duration, size, audio and scene content.')
        return
      }
      cache={key,file}
    }
    const {file}=cache
    if(id==='quality-send'){
      report.replaceChildren()
      status.textContent=t('AI 평가 중…','Reviewing edit…')
      try{
        const currentReview=await quality(file,times,scenes,providerSelect.value,t)
        report.replaceChildren(repairPanel(currentReview,previousReview,t,(prompt,index)=>busy(async()=>{
          const [result]=board(await requestBoard(prompt,providerSelect.value,index),1)
          status.textContent=''
          return result
        },t('수정 실패 · 원본 유지','Revision failed. Original kept.')),
        (scene,index)=>{
          adopt(scenes.map((s,i)=>i===index?scene:s),index)
          previousReview=currentReview
          offerRecheck(report,button('approve'),button('quality-send'),t)
        }))
        report.append(director(currentReview,t,busy,requestBoard,renderCandidate,adopt))
        status.textContent=t('평가 완료 · 원본 편집 유지','Review ready. Edit unchanged.')
      }catch{status.textContent=t('평가 실패 · MP4 저장 가능','Review failed. MP4 can still be saved.')}
      return
    }
    download(file)
    if(id==='insert-film'){
      await insert(file,times)
      dialog.close()
    }
    status.textContent=t('MP4 생성 완료','MP4 ready')
  },t('저장 실패 · H.264 인코딩이 가능한 Chrome에서 시도하세요.','Export failed. Try Chrome with H.264 encoding.'))
  dialog.oncancel=e=>{if(field.disabled)e.preventDefault()}
  dialog.onclose=()=>{stop();solid?.dispose();solid=undefined}
  button('close-creator').onclick=()=>dialog.close()
  review()
  if(location.hostname!=='127.0.0.1'){
    button('draft').disabled=true
    status.textContent=t('로컬 서버에서 --studio 옵션으로 실행하세요.','Run the local server with --studio.')
  }
  const detect=detectProviders(dialog,t)
  return ()=>{
    detect()
    pause()
    if(!rig.hidden){review();show(+seek.value)}
    dialog.showModal()
  }
}
