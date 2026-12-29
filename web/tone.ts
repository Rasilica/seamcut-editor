export type EQ = readonly number[]
export const voicePresets={dialogue:[-4,2,3,55],warm:[3,1,-2,30]}
export const flat = [0,0,0,0]
export function validTone(eq:unknown):eq is EQ {
  return Array.isArray(eq) && eq.length===4 && eq.every((n,i)=>Number.isFinite(n) && (i===3?n>=0 && n<=100:Math.abs(n)<=12))
}

// Complementary 250 Hz and 4 kHz splits, linked peak detector above −18 dBFS.
export function tone(eq:EQ,rate:number,channels:number) {
  if(!validTone(eq)) throw RangeError('Invalid EQ')
  const low=new Float64Array(channels), mid=new Float64Array(channels)
  const a=1-Math.exp(-2*Math.PI*250/rate), b=1-Math.exp(-2*Math.PI*4000/rate)
  const gains=eq.map(n=>10**(n/20))
  const attack=1-Math.exp(-1/(rate*.005)), release=1-Math.exp(-1/(rate*.12))
  let envelope=0
  return (data:Float32Array,start=0,end=data.length)=>{
    for(let i=start;i<end;i+=channels){
      let peak=0
      for(let c=0;c<channels;c++){
        const x=data[i+c]!
        low[c]=low[c]!+a*(x-low[c]!)
        mid[c]=mid[c]!+b*(x-mid[c]!)
        const y=low[c]!*gains[0]!+(mid[c]!-low[c]!)*gains[1]!+(x-mid[c]!)*gains[2]!
        data[i+c]=y
        peak=Math.max(peak,Math.abs(y))
      }
      envelope+=(peak-envelope)*(peak>envelope?attack:release)
      if(eq[3] && envelope>.126){
        const gain=(.126/envelope)**(eq[3]*.0075)
        for(let c=0;c<channels;c++) data[i+c]=data[i+c]!*gain
      }
    }
    return data
  }
}
export function checkEQ(eq:unknown){
  if(eq===undefined) return false
  if(!validTone(eq)) throw RangeError('Invalid EQ')
  return eq.some(Boolean)
}
