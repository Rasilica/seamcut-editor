import {gainAt} from './automation.ts'
import type { Inset } from 'seamcut-compose'
import type { Layer } from './background.ts'

export type Picture = Inset & { readonly group?: number; readonly row?: number; readonly link?: number }
export interface Media {
  readonly insets: readonly Picture[]
  readonly background: readonly Layer[]
}
interface Saved {
  name: string; size: number; sample?: string; group?: number; row?: number; link?: number; solo?: boolean
  at: number; duration?: number; offset?: number
}
export function validLinks(video: readonly Saved[], audio: readonly Saved[]) {
  const paired = video.filter(v => v.link !== undefined)
  const sounds = audio.filter(a => a.link !== undefined)
  return [...video,...audio].every(c=>c.group===undefined || (Number.isSafeInteger(c.group) && c.group>0)) && validRows(video) && validRows(audio) && audio.every(a => a.solo === undefined || typeof a.solo === 'boolean') &&
    paired.length === sounds.length && new Set(paired.map(v => v.link)).size === paired.length &&
    paired.every(v => Number.isSafeInteger(v.link) && v.link! > 0 && sounds.some(a =>
      a.link === v.link && a.name === v.name && a.size === v.size && a.sample === v.sample &&
      a.at === v.at && a.duration === v.duration && (a.offset ?? 0) === (v.offset ?? 0)))
}

export const soloing = (layers: readonly Layer[]) => layers.some(a => a.solo && !a.off && !a.skipped)
export function audible(layers: readonly Layer[]) {
  const solo = soloing(layers)
  return layers.filter(a => !a.skipped && !a.off && (!solo || a.solo))
    .map(a=>a.mixGain===undefined?a:{...a,volume:trimmed(a)})
}

export function moveRow<T extends {locked?: boolean}>(rows: readonly T[], from: number, to: number) {
  if (from === to || !rows[to] || rows.slice(Math.min(from,to), Math.max(from,to)+1).some(r => r.locked)) return rows
  return rows.toSpliced(from,1).toSpliced(to,0,rows[from]!)
}

// Only mirror timing and removal. A picture can be hidden without muting its sound.
export function syncPair(before: Media, patch: Partial<Media>): Media {
  const next = {insets: patch.insets ?? before.insets, background: patch.background ?? before.background}
  for (const kind of ['insets','background'] as const) {
    if (next[kind] === before[kind]) continue
    const other = kind === 'insets' ? 'background' : 'insets'
    for (const old of before[kind]) {
      if (!old.link) continue
      const partner = before[other].find(row => row.link === old.link)
      if (!partner) continue
      const row = next[kind].find(r => r.link === old.link)
      if (row && row.at === old.at && row.duration === old.duration && row.offset === old.offset) continue
      if (partner.locked || old.locked) return {insets:before.insets, background:before.background}
      const timing = row ? {at:row.at, offset:row.offset ?? 0, duration:row.duration!} : {link:undefined}
      const remove = !row && next[kind].length < before[kind].length
      const update = <T extends Picture | Layer>(rows:readonly T[]) => remove
        ? rows.filter(r => r.link !== old.link)
        : rows.map(r => r.link === old.link ? {...r,...timing} : r)
      return other === 'insets' ? {...next,insets:update(next.insets)} : {...next,background:update(next.background)}
    }
  }
  return next
}

export const trimmed=(a:Layer)=>a.volume*(a.mixGain??1)

export function setTrim(rows:readonly Layer[],id:number,mixGain:number) {
  const ids=rowIds(rows)
  if(!Number.isFinite(mixGain) || mixGain<0 || mixGain>1 || rows.some((a,i)=>ids[i]===id && a.locked)) return rows
  return rows.map((a,i)=>ids[i]===id?{...a,mixGain}:a)
}

export function peakAt(a:Layer,time:number,solo:boolean,peak:(file:File,time:number)=>number) {
  const t=time-a.at
  if(a.skipped || a.off || (solo && !a.solo) || t<0 || t>=(a.duration??Infinity)) return 0
  const source=t+(a.offset??0)
  return peak(a.file,source)*trimmed(a)*gainAt(a.gainKeys,source)
}

interface Clip { skipped?:boolean; eq?:import('./tone.ts').EQ; mixGain?:number; row?: number; at: number; duration?: number; locked?: boolean }
export function validRows(rows: readonly Clip[]) {
  const trims=new Map<number,string>()
  const ends = new Map<number,number>()
  for (const clip of [...rows].sort((a,b)=>a.at-b.at)) {
    const gain=clip.mixGain===undefined?1:clip.mixGain
    if(!Number.isFinite(gain) || gain<0 || gain>1) return false
    if (clip.skipped || clip.row === undefined) continue
    const signature=JSON.stringify([gain,clip.eq])
    if(trims.has(clip.row) && trims.get(clip.row)!==signature) return false
    trims.set(clip.row,signature)
    if (!Number.isSafeInteger(clip.row) || clip.row <= 0 || (ends.get(clip.row) ?? 0) > clip.at + 1e-8) return false
    ends.set(clip.row,clip.at + (clip.duration ?? Infinity))
  }
  return true
}

export function rowIds(rows: readonly Clip[]) {
  const ids = new Map<number,number>()
  return rows.map((clip,i)=>{
    const key = clip.row ?? -i
    if (!ids.has(key)) ids.set(key,ids.size)
    return ids.get(key)!
  })
}

export function inheritTrim<T extends Clip>(clip:T,target:Clip) {
  return clip.mixGain===target.mixGain && clip.eq===target.eq?clip:{...clip,mixGain:target.mixGain,eq:target.eq}
}

export function placeClip<T extends Clip>(rows:readonly T[], from:number, to:number) {
  const clip = rows[from]!, target = rows[to]
  if (clip.locked || target?.locked || from===to) return rows
  if (!target) {
    const end=rows.findLastIndex(r=>r.row===clip.row)
    return rows.toSpliced(from,1).toSpliced(end,0,{...clip,row:undefined})
  }
  let row = target.row ?? 1
  if (!target.row) {
    const used = new Set(rows.map(r=>r.row))
    while (used.has(row)) row++
  }
  if (rows.slice(Math.min(from,to),Math.max(from,to)+1).some(r=>r.locked) || rows.some(r=>r.row===row && r.locked)) return rows
  const next = rows.with(to,{...target,row}).with(from,inheritTrim({...clip,row},target))
  if (!validRows(next)) return rows
  return next.filter((_,i)=>i!==from).toSpliced(to,0,next[from]!)
}

export function moveTrack<T extends Clip>(rows:readonly T[],from:number,to:number){
  if(!rows[to]) return rows
  const ids=rowIds(rows)
  const groups=Array.from(new Set(ids),id=>rows.filter((_,i)=>ids[i]===id))
  const first=ids[from]!,last=ids[to]!
  if(groups.slice(Math.min(first,last),Math.max(first,last)+1).some(group=>group.some(c=>c.locked))) return rows
  return groups.toSpliced(first,1).toSpliced(last,0,groups[first]!).flat()
}
