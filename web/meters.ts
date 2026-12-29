import {tonePanel} from './tone-panel.ts'
import {peakAt,rowIds,setTrim,soloing} from './mix.ts'
import {peak} from './peaks.ts'
import type {Layer} from './background.ts'

const ko=document.documentElement.lang==='ko'
const panel=document.getElementById('meters')!

function channel(id:number) {
  const row=document.createElement('div')
  const name='A'+(id+1)
  const meter=document.createElement('meter')
  meter.min=-60
  meter.max=0
  meter.low=-12
  meter.high=-3
  meter.optimum=-18
  meter.value=-60
  meter.setAttribute('aria-label',name+(ko?' 예상 피크 dBFS':' estimated peak dBFS'))
  const db=document.createElement('span')
  const hold=document.createElement('button')
  hold.type='button'
  hold.title=name+(ko?' 최대 예상 피크 초기화 (dBFS)':' Reset estimated peak hold (dBFS)')
  const display=(value:string)=>{
    hold.textContent=(ko?'최대 ':'Max ')+value
    hold.setAttribute('aria-label',hold.title+' · '+hold.textContent)
  }
  let highest=-Infinity
  const reset=()=>{
    highest=-Infinity
    display('−∞')
    hold.classList.remove('over')
  }
  hold.onclick=reset
  reset()
  row.append(name,meter,db,hold)
  panel.append(row)
  return {row,name,reset,show:(value:number)=>{
    const level=value>0?Math.round(20*Math.log10(value)):-Infinity
    const label=level<=-60?'−∞':String(level)
    if(level>highest && level>-60){
      highest=level
      display(label)
      hold.classList.toggle('over',level>=0)
    }
    if(db.textContent===label) return
    meter.value=Math.max(-60,Math.min(level,0))
    db.textContent=label
    db.classList.toggle('over',level>=0)
  }}
}

export function meters(change:(layers:readonly Layer[])=>void) {
  let layers:readonly Layer[]=[]
  let groups:ReturnType<typeof strip>[]=[]
  const main=channel(0)
  main.row.append(ko?'본편 · 예상 피크 dBFS':'Main · estimated peak dBFS')
  function strip(id:number,clips:readonly Layer[]){
    const {row,name,show}=channel(id+1)
    const slider=document.createElement('input')
    slider.className='track-trim'
    slider.type='range'
    slider.setAttribute('aria-label',name+(ko?' 트랙 음량':' track volume'))
    slider.disabled=clips.some(a=>a.locked)
    slider.value=String(Math.round((clips[0]!.mixGain??1)*100))
    const percent=document.createElement('span')
    const update=()=>{
      percent.textContent=slider.value+'%'
      slider.setAttribute('aria-valuetext',percent.textContent)
    }
    slider.oninput=update
    slider.onchange=()=>change(setTrim(layers,id,slider.valueAsNumber/100))
    update()
    row.append(slider,percent)
    tonePanel(row,eq=>change(layers.map(a=>clips.includes(a)?{...a,eq}:a)))(clips[0]?.eq,slider.disabled)
    return {row,clips,show,slider}
  }
  function follow(time:number,original:()=>number){
    const solo=soloing(layers)
    main.show(solo?0:original())
    for(const group of groups){
      let level=0
      for(const clip of group.clips) level=Math.max(level,peakAt(clip,time,solo,peak))
      group.show(level)
    }
  }
  function show(next:readonly Layer[]){
    if(next===layers) return
    const focus=groups.findIndex(g=>g.slider===document.activeElement)
    for(const g of groups) g.row.remove()
    main.reset()
    layers=next
    const ids=rowIds(next)
    groups=Array.from(new Set(ids),id=>strip(id,next.filter((_,i)=>ids[i]===id)))
    groups[focus]?.slider.focus({preventScroll:true})
  }
  return {show,follow}
}
