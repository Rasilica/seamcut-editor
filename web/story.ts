import { parseShorts, type Recipe, type Short } from './recipe.ts'

const complete=(c:Recipe['captions'][number])=>!/^(?:그리고|하지만|그래서)요$/u.test(c.text.trim().normalize()) && /(?:[.!?。？！]|요|니다|죠|잖아|했다|한다|났다|였다|었다|았다)["'”’]?$/u.test(c.text.trim().normalize())

export function highlights(cues:Recipe['captions'],reply:unknown,duration:number){
  if(!reply || typeof reply!=='object' || !('shorts' in reply) || !Array.isArray(reply.shorts)
      || reply.shorts.length<2 || reply.shorts.length>3)throw Error('Expected 2–3 highlights')
  const ranges=reply.shorts
  const shorts=ranges.map(({start,end,title})=>{
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>end||end>=cues.length)
      throw Error('Invalid cue range')
    return {from:cues[start]!.from,to:cues[end]!.to,title}
  })
  const proposed=parseShorts(JSON.stringify({shorts}),duration)
  if(proposed.some((a,i)=>proposed.slice(i+1).some(b=>a.from<b.to && b.from<a.to)))
    throw Error('Overlapping highlights')
  const reviewEnds:number[]=[]
  const items=proposed.map((item,i)=>{
    const {start,end}=ranges[i]
    if(complete(cues[end]!))return item
    // Only drop a trailing fragment, never extend into another answer.
    const limit=Math.min(4,(item.to-item.from)/4)
    for(let j=end-1;j>=start;j--){
      const cue=cues[j]!
      if(item.to-cue.to>limit)break
      if(complete(cue) && cue.to<=cues[j+1]!.from)return {...item,to:cue.to}
    }
    reviewEnds.push(i+1)
    return item
  })
  const originals=cues.filter(c=>items.some(item=>c.from<item.to && c.to>item.from))
  return {items,reviewEnds,originals,...proofread(originals,reply,cues)}
}

export function confirmed(cues:Recipe['captions'],list:string) {
  const fixes=list.split('\n').filter(line=>line.trim()).map(line=>line.split('=').map(s=>s.trim()))
  const result=proofread(cues,{fixes},cues,true)
  if(result.changes.length!==fixes.length)throw Error('Invalid or unmatched original=correction')
  return result
}

export function proofread(cues:Recipe['captions'],reply:unknown,context=cues,manual=false) {
  if(!reply || typeof reply!=='object' || !('fixes' in reply) ||
    !Array.isArray(reply.fixes) || reply.fixes.length>30)throw Error('Invalid corrections')
  const tokens=context.flatMap(c=>c.text.normalize().match(/[\p{L}\p{N}]+/gu)??[])
  const fixes=new Map<string,string>()
  for(const pair of reply.fixes){
    if(!Array.isArray(pair) || pair.length!==2)continue
    const [a,b]=pair.map(word=>typeof word==='string'?word.normalize():word)
    if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length||
       !/^[가-힣]{2,30}$/.test(a)||!/^[가-힣]+$/.test(b))continue
    const quantity=/^(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(?:명|개|번|시|살|달|주|분|잔|장|대|편)/
    if(!manual && (quantity.test(a)||quantity.test(b)))continue
    if([...a].filter((v,i)=>b[i]!==v).length!==1 || tokens.filter(v=>v===a).length!==1)continue
    // Keep open syllables open and closed ones closed (맞다가 → 봤다가, not 보다가).
    const open=(s:string)=>(s.charCodeAt(0)-0xac00)%28===0
    if([...a].some((v,i)=>open(v)!==open(b[i]!)))continue
    fixes.set(a,fixes.has(a)?'':b)
  }
  const changes:string[]=[]
  const pairs:string[]=[]
  const corrected=cues.map(c=>({...c,text:c.text.replace(/[\p{L}\p{N}]+/gu,word=>{
    const replacement=fixes.get(word.normalize())
    if(!replacement)return word
    pairs.push(word.normalize()+'='+replacement)
    changes.push(word+' → '+replacement)
    return replacement
  })}))
  return {cues:corrected,changes,pairs:pairs.join('\n')}
}

// Fit at caption boundaries around the model's opening, never stretch a short answer to fill time.
export function story(words:Recipe['captions'],item:Short) {
  const cues=words.filter(c=>c.to>item.from && c.from<item.to)
  const from=cues[0]?.from
  if (from===undefined) throw Error('No matching speech')
  const ends=cues.filter(c=>c.to-from<=63 && c.to>item.from)
  // Prefer a nearby sentence ending without pulling in the next answer.
  const score=(c:typeof cues[number])=>Math.abs(c.to-from-60)+(complete(c)?0:20)
  if(!ends.length)throw Error("No complete caption in range")
  const floor=from+(ends[ends.length-1]!.to-from)*.75
  const end=ends.filter(c=>c.to>=floor).reduce((best,c)=>score(c)<score(best)?c:best)
  const to=end.to
  const speed=to-from>=57 ? (to-from)/60 : 1
  return {from,to,speed,reviewEnd:!complete(end),cues:cues.filter(c=>c.from<to).map(c=>({
    from:(c.from-from)/speed,to:(Math.min(to,c.to)-from)/speed,text:c.text,
  }))}
}

// MP4 needs only the leading suggestion. ZIP post metadata has a separate, stricter schema.
export function firstStory(raw:string,duration:number):Short {
  if(raw.length>100000)throw Error('Oversized response')
  const {shorts}=JSON.parse(raw)
  const item=Array.isArray(shorts) && shorts[0]
  if(!item || !Number.isFinite(item.from) || !Number.isFinite(item.to) ||
     item.from<0 || item.from>=item.to || item.to>duration || item.to-item.from>90 ||
     typeof item.title!=='string' || !item.title.trim() || item.title.length>100)throw Error('Invalid story')
  return {from:item.from,to:item.to,title:item.title.trim(),
    keyword:typeof item.keyword==='string' && item.keyword.length<=50?item.keyword:undefined}
}

// Whisper can attach a quiet title sequence to the next few spoken words.
export function leadIn(samples:Int16Array) {
  const levels:number[]=[]
  for(let i=0;i+800<=samples.length;i+=800){
    let sum=0
    for(let j=i;j<i+800;j++)sum+=samples[j]!**2
    levels.push(Math.sqrt(sum/800))
  }
  const peak=Math.max(...levels)
  const first=levels.findIndex((level,i)=>level>peak*.4 && levels[i+3]!>peak*.3 && levels[i+1]!>peak*.3)
  return first>=40 && levels.slice(0,first-2).filter(v=>v>=peak*.35).length<=3?(first-4)/20:0
}
