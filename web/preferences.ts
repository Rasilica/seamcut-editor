export type Sample={first:number,second:number,rhythm:boolean,density:number,mark:number,fade:number}

export function readSamples(raw:string|null):Sample[]{
  if(!raw || raw.length>1024)return []
  try{
    const data=JSON.parse(raw)
    const option=(n:number,max:number)=>Number.isInteger(n) && n>=0 && n<=max
    return Array.isArray(data) && data.length<=5 && data.every(s=>s && Object.keys(s).length===6 &&
      option(s.first,320) && s.first>=40 && option(s.second,320) && s.second-s.first>=40 &&
      typeof s.rhythm==='boolean' && option(s.density,2) && option(s.mark,1) && option(s.fade,2))?data:[]
  }catch{return []}
}

export function learned(samples:Sample[]):Sample|undefined {
  if(!samples.length)return
  const mean=(k:'first'|'second')=>Math.round(samples.reduce((n,s)=>n+s[k],0)/samples.length)
  function mode<K extends keyof Sample>(key:K){
    const count=(v:Sample[K])=>samples.filter(s=>s[key]===v).length
    return samples.map(s=>s[key]).reduce((a,b)=>count(a)>count(b)?a:b)
  }
  return {first:mean('first'),second:mean('second'),rhythm:mode('rhythm'),
    density:mode('density'),mark:mode('mark'),fade:mode('fade')}
}
