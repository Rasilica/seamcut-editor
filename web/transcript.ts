import type { Edit } from 'seamcut-timeline'
import { barsOf, type AllWords, type Words } from './words.ts'
import { editRange } from './range.ts'

export function cutLine(edit:Edit, words:AllWords, cue:Words, now:number) {
  const bar = barsOf(edit,words).find(b=>b.words.id===cue.id && b.at<=now && now<b.at+b.length)
  return bar ? editRange(edit,bar.at,bar.at+bar.length,false) : edit
}

export function hints(cues:readonly {text:string,from:number,to:number}[]) {
  const last = new Map<string,number>()
  return cues.map(cue=>{
    const key = cue.text.normalize().trim().toLowerCase().replace(/[.!?,…。！？]+$/u,'').replace(/\s+/g,' ')
    if (/^(어+|음+|으+|uh+|um+|erm+)$/.test(key)) return 'filler'
    const end = last.get(key)
    last.set(key,cue.to)
    return key.length >= 3 && end !== undefined && cue.from >= end && cue.from-end <= 10 ? 'repeat' : ''
  })
}
