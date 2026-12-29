// shortcut: estimate lettering from repeated high-contrast strokes. Use OCR for precise baselines.
export function analyze(frames:Uint8ClampedArray[]){
  if(frames.length!==60)throw Error('Incomplete reference')
  let warmth=0
  const activity=[0,0,0]
  const hits=[0,0,0],changes:number[]=[]
  for(const [n,data] of frames.entries()){
    const prev=frames[n-1]??data
    let change=0,best=9,band=-1,rows=0
    for(let y=0;y<96;y++){
      let strokes=0
      for(let x=0;x<96;x++){
        const i=(96*y+x)*4
        warmth+=data[i]!-data[i+2]!
        const delta=Math.abs(data[i]!-prev[i]!)+Math.abs(data[i+1]!-prev[i+1]!)+Math.abs(data[i+2]!-prev[i+2]!)
        change+=delta
        if(n<12){
          const side=Math.floor(x/32)
          activity[side]=activity[side]!+delta
        }
        if(x && Math.abs(data[i+1]!-data[i-3]!)>105)strokes++
      }
      if(strokes>9)rows++
      if(strokes>best){best=strokes;band=Math.floor(y/32)}
    }
    if(band>=0 && rows<=20)hits[band]=hits[band]!+1
    changes.push(change/(96*96*3))
  }
  const candidates=changes.map((v,i)=>({v,i})).filter(({v,i})=>i>=7 && i<=53 &&
    v>26 && v>2*changes[i-1]! && v>2*changes[i+1]!)
  let cuts:number[]|undefined,score=0
  for(const a of candidates)for(const b of candidates){
    if(b.i-a.i>=7 && a.v+b.v>score){
      score=a.v+b.v
      cuts=[0,a.i/4,b.i/4,15]
    }
  }
  const peak=Math.max(...hits)
  const high=Math.max(...activity)
  const focus=high>12*96*32*12 && high>activity.reduce((a,b)=>a+b)/2?activity.indexOf(high):undefined
  const lettering=Math.round(hits.reduce((a,b)=>a+b)*100/frames.length)
  return {opening:{focus,lettering},cuts,band:peak>=32?hits.indexOf(peak):undefined,
    tone:Math.abs(warmth)>18*96*96*60?Math.sign(warmth):0}
}
