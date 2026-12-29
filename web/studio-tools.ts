import type {Edit} from 'seamcut-timeline'
export function rollSlip(edit:Edit,i:number,d:number,roll:boolean,max:number,min=.01){
  const a=edit[i], b=edit[i+1]
  if(!a || a.isRemoved || !Number.isFinite(d) || d===0 || a.to+d>max+1e-8) return edit
  if(!roll) return a.from+d<0?edit:edit.with(i,{...a,from:a.from+d,to:a.to+d})
  if(!b || b.isRemoved || b.from+d<0 || a.to+d-a.from<min || b.to-b.from-d<min) return edit
  return edit.with(i,{...a,to:a.to+d}).with(i+1,{...b,from:b.from+d})
}
export function curve(t:number,ease:string){
  if(ease==='smoother') return t*t*t*(10+t*(6*t-15))
  if(ease==='in') return t**3
  if(ease==='out') return 1-(1-t)**3
  return ease==='smooth'?t*t*(3-2*t):t
}
export function emphasis(text:string,t:number){
  const parts=[...text.replace(/\s+/g,' ').matchAll(/\S+/g)]
  const word=parts[Math.min(parts.length-1,Math.max(0,Math.floor(t*parts.length)))]
  return {keyword:word?.[0],wordAt:word?.index}
}

export interface Looks {lut?:number[][]; shadows?:string; mids?:string; lights?:string; bend?:number}
function validate(lut:number[][]){
  if(!Array.isArray(lut)||lut.length<2||lut.length>4096||lut.some(row=>!Array.isArray(row)||row.length!==3||row.some(x=>!Number.isFinite(x)||x<0||x>1))) throw RangeError('Invalid 1D LUT')
}
export function parseCube(text:string){
  const rows=text.split(/\r?\n/).map(s=>s.split('#')[0]!.trim()).filter(s=>s&&!/^TITLE\s/.test(s))
  const count=Number(/^LUT_1D_SIZE\s+(\d+)$/.exec(rows.shift()??'')?.[1])
  if(rows.length!==count) throw RangeError('Invalid LUT size')
  const lut=rows.map(s=>s.split(/\s+/).map(Number))
  validate(lut)
  return lut
}
export function tables({lut,shadows='#808080',mids='#808080',lights='#808080',bend=0}:Looks){
  if(lut!==undefined) validate(lut)
  if(!Number.isFinite(bend)||Math.abs(bend)>100) throw RangeError('Invalid curve')
  const colors=[shadows,mids,lights].map(s=>{
    if(typeof s!=='string'||!/^#[0-9a-f]{6}$/i.test(s)) throw RangeError('Invalid color')
    return parseInt(s.slice(1),16)
  })
  return [16,8,0].map(shift=>Array.from({length:256},(_,i)=>{
    const x=i/255, w=[(1-x)**2,2*x*(1-x),x*x]
    const tint=colors.reduce((v,c,j)=>v+w[j]!*(((c>>shift)&255)-128)/510,0)
    const y=Math.min(1,Math.max(0,x+tint+bend/100*x*(1-x)))
    if(!lut) return y
    const pos=y*(lut.length-1), n=Math.floor(pos), channel=2-shift/8
    const a=lut[n]![channel]!, b=lut[Math.min(n+1,lut.length-1)]![channel]!
    return a+(b-a)*(pos-n)
  }))
}
