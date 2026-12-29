import { splitAudio } from './split-audio.ts'

export type GainKey = {readonly time:number; readonly gain:number}
export function validGain(keys?: readonly GainKey[]) {
  return keys === undefined || (Array.isArray(keys) && keys.length <= 512 &&
    keys.every((k,i)=>k && Number.isFinite(k.time) && k.time >= 0 && k.time <= 604800 &&
      Number.isFinite(k.gain) && k.gain >= 0 && k.gain <= 1 && (!i || k.time > keys[i-1].time)))
}

// Keys follow source time, so trimming does not move an existing fade.
export function moveGain(keys:readonly GainKey[], index:number, point:GainKey) {
  if (!keys[index] || keys.some((k,i)=>i!==index && Math.abs(k.time-point.time)<=1e-7)) return null
  const next=keys.with(index,point).sort((a,b)=>a.time-b.time)
  return validGain(next) ? next : null
}

export function gainAt(keys:readonly GainKey[] | undefined, time:number) {
  if (!keys?.length) return 1
  let lo=0, hi=keys.length
  while (lo<hi) {
    const mid=(lo+hi)>>>1
    if (keys[mid]!.time<=time) lo=mid+1
    else hi=mid
  }
  const a=keys[lo-1], b=keys[lo]
  if (!a) return b!.gain
  if (!b) return a.gain
  return a.gain+(b.gain-a.gain)*(time-a.time)/(b.time-a.time)
}

export function crossfade(...args:Parameters<typeof splitAudio>) {
  const [left,right,at,length,l,r]=args
  if (!(length>0)) return null
  const half=length/2
  const a=splitAudio(left,right,at,half,l,r)
  const b=splitAudio(left,right,at,-half,l,r)
  if (!a || !b) return null
  return [
    {...a[0],gainKeys:[{time:left.to-half,gain:1},{time:left.to+half,gain:0}]},
    {...b[1],gainKeys:[{time:right.from-half,gain:0},{time:right.from+half,gain:1}]},
  ] as const
}

export function duckKeys(ranges:readonly (readonly [number,number])[],offset:number,length:number) {
  const keys:GainKey[]=[]
  const add=(t:number,gain:number)=>keys.push({time:offset+t,gain})
  const sorted=[...ranges].sort(([a],[b])=>a-b)
  for(let i=0;i<sorted.length;i++){
    const [start,end]=sorted[i]!
    let stop=end
    while(i+1<sorted.length && sorted[i+1]![0]-stop<=.5)
      stop=Math.max(stop,sorted[++i]![1])
    if(start>0) add(Math.max(0,start-.12),1)
    add(start,.25)
    add(stop,.25)
    if(stop<length) add(Math.min(length,stop+.32),1)
  }
  return keys
}

export function fadeEnds(offset:number,duration:number):GainKey[] {
  const edge=Math.min(.5,duration/2)
  return [{time:offset,gain:0},{time:offset+edge,gain:1},
    ...(duration>1 ? [{time:offset+duration-edge,gain:1}] : []),
    {time:offset+duration,gain:0}]
}
