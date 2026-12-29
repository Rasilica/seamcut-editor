import type { Layer } from './background.ts'
import { fadeEnds, validGain, type GainKey } from './automation.ts'

const ko=document.documentElement.lang==='ko'
export function showGain(row:HTMLElement, layer:Layer, change:(keys:readonly GainKey[])=>void) {
  const {gainKeys:keys=[],offset=0,duration=Infinity}=layer
  const panel=row.querySelector('details')!
  panel.querySelector('summary')!.textContent=(ko?'볼륨 키프레임':'Volume keyframes')+' · '+keys.length
  const time=panel.querySelector<HTMLInputElement>('[name=seconds]')!
  const level=panel.querySelector<HTMLInputElement>('[name=level]')!
  const select=panel.querySelector('select')!
  const remove=panel.querySelector<HTMLButtonElement>('.remove-key')!
  const fade=panel.querySelector<HTMLButtonElement>('.fade-ends')!
  fade.textContent=ko?'양끝 페이드 · 최대 0.5초':'Fade both ends · up to 0.5s'
  const points=fadeEnds(offset,duration)
  fade.disabled=!!keys.length || !validGain(points)
  fade.onclick=()=>change(points)
  time.max=String(Math.min(duration,604800-offset))
  select.replaceChildren(new Option(ko?'키프레임 선택':'Select keyframe',''),
    ...keys.map(({time,gain},i)=>new Option((time-offset).toFixed(3)+'s · '+Math.round(gain*100)+'%',String(i))))
  select.disabled=!keys.length
  remove.disabled=true
  select.onchange=()=>{
    remove.disabled=!select.value
    if (!select.value) return
    const k=keys[Number(select.value)]!
    time.value=String(k.time-offset)
    level.value=String(k.gain*100)
  }
  remove.onclick=()=>change(keys.filter((_,i)=>i!==Number(select.value)))
  panel.querySelector<HTMLButtonElement>('.save-key')!.onclick=()=>{
    if (!time.reportValidity() || !level.reportValidity()) return
    const point={time:offset+time.valueAsNumber,gain:level.valueAsNumber/100}
    const next=[...keys.filter(k=>Math.abs(k.time-point.time)>1e-7),point].sort((a,b)=>a.time-b.time)
    if (validGain(next)) change(next)
    else {
      time.setCustomValidity(ko?'키프레임은 최대 512개입니다.':'Maximum 512 keyframes.')
      time.reportValidity()
      time.setCustomValidity('')
    }
  }
}
