import type { Scene } from './board.ts'

export const styles=['Classic','Real Life','Viral Shorts','Documentary','Editorial','Vlog','Minimal']
export function timing(scenes:Scene[],style:number,rhythm=false){
  if((!style && !rhythm) || scenes.length!==3)return [0,5,10,15]
  const weights=scenes.map(({script},i)=>rhythm
    ? (8+Array.from(script.trim()).length)*(i===0 ? .7 : 1)
    : Math.sqrt(4+script.trim().length)*(i===0?[1,.95,.62,1,.9,.8,1][style]!:1))
  const minimum=rhythm?60:72
  const sum=weights.reduce((a,b)=>a+b)
  const frames=weights.map(w=>minimum+Math.round((360-3*minimum)*w/sum))
  return [0,frames[0]!/24,(360-frames[2]!)/24,15]
}

export function pick(names:string[],scenes:Scene[]){
  const free=new Set(names.map((_,i)=>i))
  const result=scenes.map(()=>-1)
  const matches=scenes.flatMap(({title,script},i)=>names.map((name,j)=>{
    const words=name.normalize().toLowerCase().replace(/\.[^.]+$/,'').split(/[^\p{L}\p{N}]+/u)
    const text=(title+' '+script).normalize().toLowerCase()
    return {i,j,score:words.filter(w=>w.length>1 && text.includes(w)).join('').length}
  }))
  for(const {i,j,score} of matches.sort((a,b)=>b.score-a.score)){
    if(score && result[i]===-1 && free.delete(j))result[i]=j
  }
  const rest=[...free]
  return result.map(j=>j<0?rest.shift()??-1:j)
}

export function audit(scenes:Scene[],assets:number[]){
  const warnings:string[]=[]
  if(new Set(scenes.map(s=>s.title.trim())).size<scenes.length)warnings.push('제목 반복 / Repeated title')
  if(new Set(scenes.map(s=>s.script.trim())).size<scenes.length)warnings.push('대본 반복 / Repeated line')
  if(new Set(scenes.map((s,i)=>assets[i]===-1?s.motion:assets[i])).size<scenes.length)warnings.push('화면 반복 / Repeated visual')
  if(scenes.some(s=>s.script.length>45 || s.title.length>15))warnings.push('긴 문장 / Long text')
  if(scenes.some(s=>/여러분 안녕|알아보겠습니다|혁신적인|game.changer|let.s dive/i.test(s.script)))warnings.push('상투적 표현 / Stock phrase')
  return warnings
}

export function clicks(times:number[]){
  const pcm=new Float32Array(48000*15)
  for(const time of times.slice(1,3)){
    const offset=Math.round(time*48000)
    for(let i=0;i<3840;i++)pcm[offset+i]=.12*Math.sin(.13*i)*Math.exp(-i/550)*Math.min(1,i/80)
  }
  return pcm
}

// Prefer visible, gently moving shots over blank frames and abrupt cuts.
export function bestWindow(windows:number[][][]){
  const scores=windows.map(frames=>frames.reduce((score,pixels,i)=>{
    const mean=pixels.reduce((a,b)=>a+b,0)/pixels.length
    const last=frames[i-1]??pixels
    const change=pixels.reduce((sum,p,j)=>sum+Math.abs(p-last[j]!),0)/pixels.length
    return score+(mean<18 || mean>242?-100:0)+Math.min(change,25)-Math.max(0,change-45)
  },0))
  return scores.indexOf(Math.max(...scores))
}

// Keep questions and exclamations on a straight cut.
export function cue(script:string,phase:number){
  const shade=/[.。…]$/.test(script.trim())?Math.max(0,phase-.94)*6:0
  if(phase<.05 || phase>=.96)return {text:'',shade}
  const chars=Array.from(script.trim())
  if(chars.length<=18)return {text:script,shade}
  const middle=Math.ceil(chars.length/2)
  const radius=Math.floor(chars.length/6)
  const breaks=chars.map((_,i)=>i).filter(i=>Math.abs(i-middle)<=radius)
  const score=(i:number)=>Math.abs(i-middle)+
    (/[,.!?，。！？]/.test(chars[i-1]!)?0:/\s/.test(chars[i]!)?radius+1:chars.length)
  const split=breaks.sort((a,b)=>score(a)-score(b))[0]!
  const swap=.05+.91*split/chars.length
  return {text:(phase<swap?chars.slice(0,split):chars.slice(split)).join('').trim(),shade}
}

// 21 consecutive frame differences centred on the proposed cut.
export function cutShift(motion:number[],pauses:number[]){
  const score=(shift:number)=>motion[10+shift]!+Math.abs(shift)*.8
  const choices=pauses.length?pauses:motion.map((_,i)=>i-10)
  return choices.reduce((best,n)=>score(n)<score(best)?n:best,pauses[0]??0)
}

export type Delivery={word:string,tone:'question'|'punch'|'calm'}
export function delivery(lines:string[],data:unknown):Delivery[]{
  if(!Array.isArray(data) || data.length!==3 || lines.length!==3)throw Error('Invalid delivery')
  return data.map((item,i)=>{
    if(!item || typeof item.word!=='string' || !item.word.trim() || item.word.length>16 ||
      !lines[i]!.includes(item.word) || !['question','punch','calm'].includes(item.tone))
      throw Error('Invalid highlight')
    return {word:item.word,tone:item.tone}
  })
}

export function spoken(line:string,phase:number,{word,tone}:Delivery){
  const [start,reveal,end]={question:[.04,.32,.89],punch:[.02,.14,.96],calm:[.1,.27,.92]}[tone] as [number,number,number]
  if(phase<start || phase>=end)return {text:''}
  const prefix=line.slice(0,line.indexOf(word)).trimEnd()
  return {text:phase<reveal && prefix?prefix:line}
}
