import {gainAt,validGain,type GainKey} from './automation.ts'
import type {Layer} from './background.ts'

export function curve(el:HTMLElement,layer:Layer,length:number,commit:(keys:readonly GainKey[])=>void){
  el.querySelector('.gain-curve')?.remove()
  const {offset=0,gainKeys:keys}=layer
  if(!keys?.length) return
  const root=document.createElement('div')
  root.className='gain-curve'
  root.setAttribute('aria-hidden','true')
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 100 100')
  svg.setAttribute('preserveAspectRatio','none')
  const line=document.createElementNS(ns,'polyline')
  svg.append(line)
  root.append(svg)
  el.append(root)
  const end=offset+length
  const inside=(k:GainKey)=>k.time>=offset && k.time<=end
  const x=(k:GainKey)=>100*(k.time-offset)/length
  const y=(k:GainKey)=>100*(1-k.gain)
  function draw(points:readonly GainKey[]){
    line.setAttribute('points',[[0,100*(1-gainAt(points,offset))],...points.filter(inside).map(k=>[x(k),y(k)]),
      [100,100*(1-gainAt(points,end))]].join(' '))
  }
  draw(keys)
  for(const [i,k] of keys.entries()){
    if(!inside(k)) continue
    const dot=document.createElement('b')
    root.append(dot)
    function place(point:GainKey){
      dot.style.left=x(point)+'%'
      dot.style.top=y(point)+'%'
      dot.title=(point.time-offset).toFixed(3)+'s · '+Math.round(point.gain*100)+'%'
    }
    place(k)
    if(layer.locked) continue
    dot.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary) return
      e.stopPropagation()
      e.preventDefault()
      dot.setPointerCapture(e.pointerId)
      const rect=root.getBoundingClientRect()
      let next=keys
      dot.onpointermove=m=>{
        if(m.pointerId!==e.pointerId) return
        const time=k.time+(m.clientX-e.clientX)*length/rect.width
        const gain=k.gain-(m.clientY-e.clientY)/rect.height
        const point={time:Math.max(offset,Math.min(end,time)),gain:Math.max(0,Math.min(1,gain))}
        const candidate=keys.with(i,point)
        if(!validGain(candidate)) return
        next=candidate
        draw(next)
        place(point)
      }
      dot.onlostpointercapture=()=>{
        dot.onpointermove=null
        draw(keys)
        place(k)
      }
      dot.onpointerup=up=>{
        if(up.pointerId===e.pointerId && next!==keys && root.isConnected) commit(next)
      }
    }
  }
}
