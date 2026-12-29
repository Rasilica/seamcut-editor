import {inheritTrim,rowIds,validRows,type Media,type Picture} from './mix.ts'
import type {Layer} from './background.ts'

type Clip=Picture|Layer
export const all=(m:Media)=>[...m.insets,...m.background]

export function pick(media:Media, seeds:readonly Clip[]):Media {
  const clips=all(media)
  const selected=new Set(seeds)
  for(const c of selected) {
    for(const other of clips) {
      if((c.link && c.link===other.link)||(c.group && c.group===other.group)) selected.add(other)
    }
  }
  return {insets:media.insets.filter(c=>selected.has(c)),background:media.background.filter(c=>selected.has(c))}
}

function ids(media:Media,key:'group'|'link'|'row'){
  const used=new Set(all(media).map(c=>c[key]))
  const assigned=new Map<number,number>()
  let next=1
  return (old:number)=>{
    while(used.has(next)) next++
    if(!assigned.has(old)) assigned.set(old,next++)
    return assigned.get(old)!
  }
}

function update(media:Media, part:Media, change:(c:Clip)=>Partial<Pick<Clip,'at'|'group'>>):Media {
  const selected=new Set(all(part))
  if([...selected].some(c=>c.locked)) return media
  const apply=<T extends Clip>(c:T)=>selected.has(c)?{...c,...change(c)}:c
  return {insets:media.insets.map(apply),background:media.background.map(apply)}
}

export function grouped(media:Media,part:Media,on:boolean){
  const group=on?ids(media,'group')(1):undefined
  return update(media,part,()=>({group}))
}

export function alignStart(media:Media,part:Media,time:number,end:number){
  const clips=all(part)
  if(!clips.length || !Number.isFinite(time)) return media
  return shift(media,part,time-Math.min(...clips.map(c=>c.at)),end)
}

export function shift(media:Media,part:Media,delta:number,end:number){
  if(all(part).some(c=>c.at+delta<0 || c.at+delta>=end)) return media
  const next=update(media,part,c=>({at:c.at+delta}))
  return validRows(next.insets)&&validRows(next.background)?next:media
}

export function paste(media:Media,part:Media,time:number,end:number):Media{
  const clips=all(part)
  const start=Math.min(...clips.map(c=>c.at))
  if(!clips.length || media.insets.length+part.insets.length>128 ||
    media.background.length+part.background.length>128 ||
    clips.some(c=>time+(c.at-start)>=end)) return media
  const group=ids(media,'group'),link=ids(media,'link'),row=ids(media,'row')
  const copy=<T extends Clip>(c:T)=>({...c,at:time+(c.at-start),locked:false,
    group:c.group && group(c.group),link:c.link && link(c.link),row:c.row && row(c.row)})
  return {insets:[...media.insets,...part.insets.map(copy)],background:[...media.background,...part.background.map(c=>copy({...c,mainId:undefined,stemId:undefined,skipped:undefined}))]}
}

// Video lanes run bottom-up, audio lanes top-down.
export function transfer(media:Media,part:Media,down:number,seconds:number,end:number,drag:keyof Media='insets'){
  const fresh=ids(media,'row')
  function move<T extends Clip>(rows:readonly T[], chosen:readonly T[], delta:number){
    if(!chosen.length) return {rows,chosen}
    const lanes=rowIds(rows)
    const selected=new Set(chosen)
    const targets=new Map<number,number>()
    const moved:T[]=[]
    for(const c of chosen){
      const from=lanes[rows.indexOf(c)]!
      const to=from+delta
      const dest=rows[lanes.indexOf(to)]
      if(!dest || c.locked || c.at+seconds<0 || c.at+seconds>=end ||
        rows.some((r,i)=>r.locked && lanes[i]!>=Math.min(from,to) && lanes[i]!<=Math.max(from,to))) return null
      targets.set(to,dest.row??fresh(to))
    }
    const next=rows.flatMap((c,i)=>{
      const lane=lanes[i]!
      if(!selected.has(c)) return [{lane,clip:targets.has(lane)?{...c,row:targets.get(lane)!}:c}]
      const clip=inheritTrim({...c,row:targets.get(lane+delta)!,at:c.at+seconds},rows[lanes.indexOf(lane+delta)]!)
      moved.push(clip)
      return [{lane:lane+delta,clip}]
    }).sort((a,b)=>a.lane-b.lane).map(item=>item.clip)
    return validRows(next)?{rows:next,chosen:moved}:null
  }
  const pair=part.insets.length===1 && part.background.length===1 && part.insets[0]!.link &&
    part.insets[0]!.link===part.background[0]!.link
  const video=move(media.insets,part.insets,pair && drag==='background'?0:-down)
  const audio=move(media.background,part.background,pair && drag==='insets'?0:down)
  if(!video || !audio) return null
  return {media:{insets:video.rows,background:audio.rows},part:{insets:video.chosen,background:audio.chosen}}
}

// Motion and gain keys use source time. Only the right half advances its offset.
export function splitVideo(media:Media,part:Media,time:number){
  const [video]=part.insets
  const [audio]=part.background
  if(!video || part.insets.length!==1 || part.background.length!==(video.link?1:0) ||
    video.link!==audio?.link || video.locked || audio?.locked || media.insets.length>=128 ||
    (audio && media.background.length>=128)) return null
  const left=time-video.at, right=video.duration-left
  if(!(left>=.001 && right>=.001)) return null
  const link=video.link ? ids(media,'link')(video.link) : undefined
  const fresh=ids(media,'row')
  function divide<T extends Clip>(rows:readonly T[],clip:T){
    const row=clip.row??fresh(rows===media.insets?1:2)
    const tail={...clip,at:time,offset:(clip.offset??0)+left,duration:right,row,link}
    return {rows:rows.toSpliced(rows.indexOf(clip),1,{...clip,duration:left,row},tail),tail}
  }
  const v=divide(media.insets,video)
  const a=audio && divide(media.background,audio)
  return {media:{insets:v.rows,background:a?.rows??media.background},
    part:{insets:[v.tail],background:a?[a.tail]:[]}}
}
