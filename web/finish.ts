import { linesOf } from 'seamcut/editor'
export const drift=(video:number,audio:number)=>Math.abs(video-audio)>.1
export function dark(data:Uint8ClampedArray) {
  let sum=0
  for(let i=0;i<data.length;i+=4) sum+=data[i]!+data[i+1]!+data[i+2]!
  return sum*4<data.length*3*10
}
export function pages(text:string,width:(s:string)=>number) {
  const lines=linesOf(text.replace(/\s+/g,' '),860,width)
  const result:string[][]=[]
  for(let i=0;i<lines.length;i+=2)result.push(lines.slice(i,i+2))
  return result
}

// The crop follows a short median window, reset at each shot boundary.
export function steady(points:number[],cuts:number[]){
  return points.map((x,i)=>{
    const start=2*(cuts.findLast(t=>t<=i/2)??0)
    const end=2*(cuts.find(t=>t>i/2)??Infinity)
    const radius=Math.min(2,i-Math.ceil(start),Math.ceil(end)-1-i,points.length-1-i)
    const nearby=points.slice(i-radius,i+radius+1)
    return nearby.length<3?x:nearby.sort((a,b)=>a-b)[Math.floor(nearby.length/2)]!
  })
}
