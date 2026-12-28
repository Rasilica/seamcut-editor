import { ALL_FORMATS, BlobSource, Input, VideoSampleSink, BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny'
import { studio3D } from "./solid.ts"
import { board, visibleArt, motions, type Scene } from './board.ts'

type Rig={zoom:number,light:number}
type Draw=(canvas:HTMLCanvasElement,time:number)=>void

function paint(canvas:HTMLCanvasElement, scenes:Scene[], time:number, rig:Rig, solid?:ReturnType<typeof studio3D>) {
  const ctx=canvas.getContext('2d')!
  const i=Math.min(2,Math.floor(time/5)), phase=(time-i*5)/5
  const scene=scenes[i]!
  ctx.fillStyle='#08131f'
  ctx.fillRect(0,0,720,1280)
  if(!scene) return
  ctx.save()
  ctx.translate(360,475)
  ctx.fillStyle=ctx.strokeStyle=['#55e6c1','#ffbb73','#86bfff'][i]!
  const a=phase*Math.PI*2
  if(scene.motion==='knot'||scene.motion==='rings'||scene.motion==='crystal'){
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
  ctx.fillText('0'+(i+1)+'   /   03',-300,-355)
  ctx.fillRect(-300,675,600*time/15,5)
  ctx.restore()
  ctx.fillStyle='white'
  ctx.textAlign='center'
  ctx.font='bold 56px sans-serif'
  ctx.fillText(scene.title,360,802+25*(1-phase)**4,620)
  ctx.font='36px sans-serif'
  const chars=Array.from(scene.script)
  for(let y=905;chars.length;y+=48){
    const gap=chars.slice(0,17).lastIndexOf(' ')
    const count=chars.length>16 && gap>=10 ? gap+1 : 16
    ctx.fillText(chars.splice(0,count).join('').trim(),360,y,614)
  }
  ctx.textAlign='start'
}

async function encode(draw:Draw, progress:(n:number)=>void) {
  const canvas=document.createElement('canvas')
  canvas.width=720
  canvas.height=1280
  const target=new BufferTarget()
  const output=new Output({target,format:new Mp4OutputFormat()})
  const video=new CanvasSource(canvas,{codec:'avc',bitrate:3500000})
  output.addVideoTrack(video)
  try {
    await output.start()
    for(let frame=0;frame<360;frame++){
      draw(canvas,frame/24)
      await video.add(frame/24,1/24)
      if(frame%24===0) progress(frame/24)
    }
    await output.finalize()
  } catch(error) {
    await output.cancel().catch(()=>{})
    throw error
  }
  return new File([target.buffer!], 'Seamcut-'+Date.now()+'.mp4',{type:'video/mp4'})
}

async function inspectMovie(file:File){
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try {
    const video=await input.getPrimaryVideoTrack()
    if(!video || (await input.getAudioTracks()).length || await video.getDisplayWidth()!==720 ||
      await video.getDisplayHeight()!==1280 || Math.abs(await video.computeDuration()-15)>.04) throw Error()
    const sink=new VideoSampleSink(video)
    const ctx=new OffscreenCanvas(90,160).getContext('2d',{willReadFrequently:true})!
    for(const time of [2.5,7.5,12.5]){
      const frame=await sink.getSample(time)
      if(!frame) throw Error()
      try {frame.draw(ctx,0,0,90,160)} finally {frame.close()}
      if(!visibleArt(ctx.getImageData(0,20,90,75).data)) throw Error()
    }
  } finally {input.dispose()}
}

function download(file:File){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=file.name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

export function creator(t:(ko:string,en:string)=>string,pause:()=>void,insert:(file:File)=>Promise<void>) {
  const dialog=document.createElement('dialog')
  dialog.id='creator'
  dialog.setAttribute('aria-label','AI Studio')
  dialog.innerHTML=`
    <button id="close-creator">${t('닫기','Close')}</button>
    <h2>AI Studio · 2D / 3D</h2>
    <div class="desk"><div>
      <canvas width="720" height="1280" aria-label="${t('무음 영상','Silent film')}"></canvas>
      <input type="range" min="0" max="15" step="0.01" value="0" aria-label="${t('시각','Time')}">
      <button id="watch">${t('무음 미리보기','Silent preview')}</button> 9:16 · 15s
    </div><fieldset>
      <label>${t('영상 아이디어','Film idea')}<textarea maxlength="1200" rows="3"></textarea></label>
      <select aria-label="CLI"><option value="claude">Claude</option><option value="codex">Codex</option></select>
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
      </div>
      <div id="shots"></div>
      <div id="rig" hidden>
        <label>${t('3D 카메라 확대','3D camera zoom')}<input type="range" min="75" max="120" value="100"></label>
        <label>${t('조명 방향','Light direction')}<input type="range" min="-6" max="6" value="3"></label>
      </div>
      <button id="approve">${t('장면 승인','Approve scenes')}</button>
      <button id="movie" class="main">${t('무음 MP4 저장','Save silent MP4')}</button>
      <button id="insert-film">${t('MP4 저장 + 타임라인 추가','Save MP4 + add to timeline')}</button>
      <p>${t('프로젝트 복원 시 저장한 MP4를 다시 연결하세요.','Keep the MP4 to relink when restoring the project.')}</p>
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
  const current=()=>Math.min(2,Math.floor(+seek.value/5))
  const snapshot=()=>({scenes,idea:input.value,zoom:zoom.value,light:light.value,time:+seek.value})
  type Version=ReturnType<typeof snapshot>
  let past:Version[]=[], future:Version[]=[]
  let cache:{key:string,file:File}|undefined
  let solid:ReturnType<typeof studio3D>|undefined
  const draw:Draw=(target,time)=>{
    if(!rig.hidden && !solid) solid=studio3D()
    paint(target,scenes,time,{zoom:+zoom.value/100,light:+light.value},solid)
  }
  let scenes:Scene[]=[], animation=0
  const stop=()=>{
    cancelAnimationFrame(animation)
    animation=0
    button('watch').textContent=t('무음 미리보기','Silent preview')
  }
  const show=(time:number)=>{
    seek.value=String(time)
    dialog.querySelector('#shot-time')!.textContent=t('장면 ','Scene ')+(current()+1)+' · '+seek.value+'s '
    try {draw(canvas,time)} catch {
      canvas.width=720
      stop()
      status.textContent=t('3D에는 WebGL 2가 필요합니다. 2D 모션을 선택할 수 있습니다.','3D requires WebGL 2. Choose a 2D motion instead.')
      button('approve').disabled=button('movie').disabled=button('insert-film').disabled=true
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
    const tick=()=>{
      const time=Math.min(15,(performance.now()-start)/1000)
      if(!show(time)) return
      if(time<15) animation=requestAnimationFrame(tick)
      else stop()
    }
    tick()
  }
  const review=(edited=false)=>{
    if(edited) future=[]
    versions.hidden=!scenes.length
    button('previous-board').disabled=!past.length
    button('next-board').disabled=!future.length
    rig.hidden=!scenes.some(s=>motions.indexOf(s.motion)>=3)
    button('insert-film').disabled=button('movie').disabled=true
    button('approve').disabled=!scenes.length
    button('watch').disabled=seek.disabled=!scenes.length
    status.textContent=''
  }
  function restore(back:boolean){
    const version=(back?past:future).at(-1)
    if(!version) return
    stop()
    past=back?past.slice(0,-1):[...past,snapshot()]
    future=back?[...future,snapshot()]:future.slice(0,-1)
    scenes=version.scenes
    input.value=version.idea
    zoom.value=version.zoom
    light.value=version.light
    note.value=''
    review()
    list()
    show(version.time)
  }
  button('previous-board').onclick=()=>restore(true)
  button('next-board').onclick=()=>restore(false)
  rig.oninput=()=>{stop();review(true);show(+seek.value)}
  function list(){
    shots.replaceChildren(...scenes.map((s,i)=>{
      const row=document.createElement('div')
      row.innerHTML=`<strong>${i*5}–${i*5+5}s</strong>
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
      row.oninput=()=>{
        scenes=scenes.map((item,j)=>j===i?{...item,motion:motions[motion.selectedIndex]!,title:title.value,script:script.value}:item)
        review(true)
        stop()
        show(i*5)
      }
      row.querySelector('button')!.onclick=()=>generate(i)
      return row
    }))
  }
  async function busy(action:()=>Promise<void>,failure:string){
    stop()
    seek.disabled=button('watch').disabled=true
    field.disabled=button('close-creator').disabled=true
    status.textContent=t('작업 중…','Working…')
    try {await action()} catch {status.textContent=failure}
    finally {seek.disabled=button('watch').disabled=!scenes.length;field.disabled=button('close-creator').disabled=false}
  }
  button('revise').onclick=()=>{
    if(!note.value.trim()) return note.focus()
    generate(current(),target.value as keyof Scene)
  }
  function generate(index:number|null,part?:keyof Scene){
    if(!part && !input.value.trim()) return input.focus()
    const provider=dialog.querySelector('select')!.value
    return busy(async()=>{
      const before=snapshot()
      const prompt=part?`Edit only ${part} at ${seek.value}s: ${note.value.trim()}`:input.value
      const payload={prompt,provider,replace:index,scenes:index===null?undefined:board(scenes)}
      const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      if(!response.ok) throw Error()
      const data=await response.json()
      if(index===null) scenes=board(data)
      else {
        const replacement=board(data,1)[0]!
        scenes=scenes.map((s,i)=>i!==index?s:part?{...s,[part]:replacement[part]}:replacement)
      }
      if(before.scenes.length) past=[...past.slice(-19),before]
      note.value=''
      review(true)
      list()
      status.textContent=t('대본을 확인하고 승인하세요.','Review the script before approval.')
      show(part?before.time:(index??0)*5)
    },t('생성 실패 · 대본, 로컬 서버 --studio 옵션과 CLI 로그인을 확인하세요.','Generation failed. Check script, local --studio option and CLI login.'))
  }
  button('draft').onclick=()=>generate(null)
  button('approve').onclick=()=>{
    try {board(scenes)} catch {status.textContent=t('제목과 대본을 채워 주세요.','Fill all titles and scripts.');return}
    button('insert-film').disabled=button('movie').disabled=false
    button('approve').disabled=true
    status.textContent=t('승인 완료','Approved')
  }
  for(const id of ['movie','insert-film']) button(id).onclick=()=>busy(async()=>{
    board(scenes)
    const key=JSON.stringify([scenes,zoom.value,light.value])
    if(cache?.key!==key){
      const file=await encode(draw,n=>status.textContent=n+' / 15s')
      status.textContent=t('세 장면 검사 중…','Checking three scenes…')
      try {await inspectMovie(file)} catch {
        status.textContent=t('영상 검사 실패 · 길이, 해상도, 무음 또는 장면을 확인하세요.','Check failed. Verify duration, size, silence and scene content.')
        return
      }
      cache={key,file}
    }
    const {file}=cache
    download(file)
    if(id==='insert-film'){
      await insert(file)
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
  return ()=>{
    pause()
    if(!rig.hidden){review();show(+seek.value)}
    dialog.showModal()
  }
}
