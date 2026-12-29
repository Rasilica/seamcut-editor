export function marquee(place:HTMLElement, choose:(keys:string[],add:boolean)=>void){
  place.addEventListener('pointerdown',start=>{
    if(start.target!==place || start.button!==0 || !start.isPrimary) return
    start.preventDefault()
    place.setPointerCapture(start.pointerId)
    const box=document.createElement('div')
    box.className='clip-box'
    document.body.append(box)
    const events=new AbortController()
    const opts={signal:events.signal}
    const cancel=()=>{
      events.abort()
      box.remove()
      if(place.hasPointerCapture(start.pointerId)) place.releasePointerCapture(start.pointerId)
    }
    const bounds=(e:PointerEvent)=>new DOMRect(Math.min(start.clientX,e.clientX),Math.min(start.clientY,e.clientY),
      Math.abs(e.clientX-start.clientX),Math.abs(e.clientY-start.clientY))
    place.addEventListener('pointermove',e=>{
      if(e.pointerId!==start.pointerId) return
      const r=bounds(e)
      Object.assign(box.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})
    },opts)
    place.addEventListener('pointerup',e=>{
      if(e.pointerId!==start.pointerId) return
      const r=bounds(e)
      cancel()
      const keys=[...place.querySelectorAll<HTMLElement>('[data-key]')].filter(el=>{
        const b=el.getBoundingClientRect()
        return r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top
      }).map(el=>el.dataset['key']!)
      choose(keys,start.shiftKey)
    },opts)
    place.addEventListener('lostpointercapture',cancel,opts)
    window.addEventListener('blur',cancel,opts)
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.stopPropagation();cancel()}
    },{...opts,capture:true})
  })
}
