import { cutAt, type Edit } from 'seamcut-timeline'

// Sample the motion area only, excluding the permanent title and counter.
export function visibleArt(data:Uint8ClampedArray){
  let bright=0,dim=0
  for(let i=0;i<data.length;i+=4){
    if(Math.max(data[i]!,data[i+1]!,data[i+2]!)>70) bright++
    else dim++
  }
  return Math.min(bright,dim)>data.length/800
}

export function splitFilm(edit:Edit,times=[0,5,10,15]){
  const index=edit.length-1
  return cutAt(cutAt(edit,index,times[2]!),index,times[1]!)
}

export const motions=['orbit','bars','wave','knot','crystal','rings'] as const
export type Scene = { title:string, script:string, motion:typeof motions[number] }

export function board(data:unknown,count:1|3=3):Scene[] {
  const line=(value:unknown,max:number)=>typeof value==='string' && value.trim() && value.length<=max && !/[\r\n]/.test(value)
  if(!Array.isArray(data) || data.length!==count || !data.every(s=>s && Object.keys(s).length===3 &&
    line(s.title,20) && line(s.script,60) && motions.includes(s.motion)))
    throw Error('Invalid storyboard')
  return data
}
