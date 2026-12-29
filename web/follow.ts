import {partOf, planOf, type Edit} from 'seamcut-timeline'
import type {Layer} from './background.ts'
import {validRows} from './mix.ts'

// A split stem starts at zero in its own file, just like the silent derived video.
export function follow(before:Edit, after:Edit, layers:readonly Layer[], added:readonly Layer[]=[]):readonly Layer[] | null {
  if(!layers.some(a=>a.stemId!==undefined)) return layers
  const plan=planOf(after)
  const ids=new Set(before.map(p=>p.id))
  const result:Layer[]=[]
  let row=Math.max(0,...layers.map(a=>a.row??0))
  for(const a of layers){
    if(a.stemId===undefined){ result.push(a); continue }
    const old=before.find(p=>p.id===a.stemId)
    if(!old) return null
    const pieces=after.filter(p=>p.id===old.id || (!ids.has(p.id) && p.source===old.source &&
      p.from>=old.from && p.to<=old.to))
    if(pieces.length>128-result.length || (a.locked && pieces.length!==1)) return null
    const lane=a.row??(pieces.length>1 ? ++row : undefined)
    for(const p of pieces){
      if(p.source!==old.source && !added.includes(a)) return null
      const part=partOf(plan,p)
      const at=part ? part.at+(p.from-part.from) : 0
      const duration=p.to-p.from
      if(a.locked && (at!==a.at || (a.offset??0)!==p.from || duration!==a.duration || !!a.skipped!==p.isRemoved)) return null
      result.push({...a,stemId:p.id,row:lane,at,offset:p.from,duration,skipped:p.isRemoved})
    }
  }
  return result.length<=128 && validRows(result) ? result : null
}
