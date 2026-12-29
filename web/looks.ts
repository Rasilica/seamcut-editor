import {parseCube,tables,type Looks} from './studio-tools.ts'
const ko=document.documentElement.lang==='ko'
export function looks(change:(value:Looks)=>void){
  const panel=document.createElement('div')
  panel.className='looks'
  document.getElementById('grading')!.append(panel)
  let current:Looks={}
  const keys=['shadows','mids','lights'] as const
  const wheels=keys.map((key,i)=>{
    const label=document.createElement('label')
    const input=document.createElement('input')
    input.type='color'
    input.onchange=()=>change({...current,[key]:input.value})
    const wheel=document.createElement('canvas')
    wheel.width=wheel.height=64
    wheel.setAttribute('aria-hidden','true')
    const ctx=wheel.getContext('2d')!
    const disk=ctx.createImageData(64,64)
    for(let y=0;y<64;y++) for(let x=0;x<64;x++){
      const angle=Math.atan2(y-32,x-32), radius=Math.hypot(y-32,x-32)
      if(radius>32) continue
      const at=(y*64+x)*4
      for(let c=0;c<3;c++) disk.data[at+c]=128+radius*3.95*Math.cos(angle-c*Math.PI*2/3)
      disk.data[at+3]=255
    }
    ctx.putImageData(disk,0,0)
    wheel.onclick=event=>{
      const x=Math.floor(event.offsetX*64/wheel.clientWidth),y=Math.floor(event.offsetY*64/wheel.clientHeight)
      const rgb=ctx.getImageData(x,y,1,1).data
      if(rgb[3]) change({...current,[key]:'#'+Array.from(rgb.slice(0,3),n=>n.toString(16).padStart(2,'0')).join('')})
    }
    const group=document.createElement("div")
    group.append(wheel)
    label.append((ko?['암부','중간톤','명부']:['Shadows','Mids','Lights'])[i]!,input)
    group.append(label)
    panel.append(group)
    return input
  })
  const bend=document.createElement('input')
  bend.type='range'
  bend.min='-100'
  bend.max='100'
  bend.onchange=()=>change({...current,bend:+bend.value})
  const label=document.createElement('label')
  label.append(ko?'중간톤 커브':'Midtone curve',bend)
  const file=document.createElement('input')
  file.type='file'
  file.accept='.cube'
  const load=document.createElement('label')
  load.append('1D LUT (.cube)',file)
  const status=document.createElement('span')
  status.role='status'
  file.onchange=async()=>{
    const source=file.files?.[0], before=current
    if(!source) return
    file.value=''
    try{
      if(source.size>512000) throw RangeError()
      const lut=parseCube(await source.text())
      if(current===before) change({...current,lut})
    }catch{status.textContent=ko?'지원하지 않는 1D LUT입니다.':'Unsupported 1D LUT'}
  }
  const scope=document.createElement('canvas')
  scope.width=256
  scope.height=72
  const sample=document.createElement('button')
  sample.type='button'
  sample.textContent=ko?'원본 프레임 RGB 히스토그램':'Source frame RGB histogram'
  sample.onclick=()=>{
    const video=document.querySelector<HTMLVideoElement>('#players video:not([inert])')
    if(!video || video.readyState<2) return
    const ctx=scope.getContext('2d')!
    ctx.globalCompositeOperation='source-over'
    ctx.drawImage(video,0,0,256,72)
    const pixels=ctx.getImageData(0,0,256,72).data
    ctx.clearRect(0,0,256,72)
    ctx.globalCompositeOperation='lighter'
    for(const [c,color] of ['#f00','#0f0','#00f'].entries()){
      const bins=new Uint32Array(256)
      for(let i=c;i<pixels.length;i+=4) bins[pixels[i]!]!++
      ctx.fillStyle=color
      const scale=72/Math.max(...bins)
      bins.forEach((n,x)=>ctx.fillRect(x,72,1,-n*scale))
    }
  }
  const graph=document.createElement('canvas')
  graph.width=256
  graph.height=64
  panel.append(label,graph,load,status,sample,scope)
  const svg=document.createElementNS('http://www.w3.org/2000/svg','feComponentTransfer')
  document.getElementById('color-adjust')!.append(svg)
  return (look?:Looks)=>{
    current=look??{}
    wheels.forEach((wheel,i)=>wheel.value=current[keys[i]!]??'#808080')
    bend.value=String(current.bend??0)
    const plot=graph.getContext('2d')!
    plot.clearRect(0,0,256,64)
    const channels=tables(current)
    graph.setAttribute('aria-label',ko?'LUT와 색상 보정을 적용한 RGB 커브':'RGB curves with LUT and tint')
    channels.forEach((values,channel)=>{
      plot.strokeStyle=['#ff7777','#73e6be','#85baff'][channel]!
      plot.beginPath()
      values.forEach((value,i)=>plot.lineTo(i,63*(1-value)))
      plot.stroke()
    })
    status.textContent=current.lut?'LUT · '+current.lut.length:''
    svg.replaceChildren(...(look?channels.map((values,i)=>{
      const node=document.createElementNS(svg.namespaceURI,'feFunc'+'RGB'[i])
      node.setAttribute('type','table')
      node.setAttribute('tableValues',values.join(' '))
      return node
    }):[]))
  }
}
