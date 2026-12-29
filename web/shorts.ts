import type { Video } from './video.ts'
import { zipSync } from 'fflate'
import { original } from 'seamcut/editor'
import { steady } from './finish.ts'
import { scenes, trackFaces } from './frames.ts'
import type { Short } from './recipe.ts'
import { download, save } from './save.ts'
import type { Piece } from 'seamcut-timeline'
import type { AllWords } from './words.ts'

export type Entry = {piece:Piece,item:Short,video:Video}

const presets = {
  box:{backdrop:'box',animation:'rise'},
  outline:{backdrop:'outline',animation:'none'},
  mint:{backdrop:'outline',animation:'fade',color:'#7CFFDC'},
} as const

function details({item,piece}:Entry,words:AllWords,style:keyof typeof presets) {
  const from = piece.from+item.from, to = piece.from+item.to
  const cues = words.filter(c=>c.source===piece.source && c.from<to && c.to>from)
  const keyword = item.keyword ?? item.title.split(/\s+/).find(w=>cues.some(c=>c.text.includes(w)))
  const captions = cues.map(({from,to,text})=>({from,to,text,keyword,size:'medium' as const,
    ...presets[style]}))
  const description = item.description ?? (cues.map(c=>c.text).join(' ').slice(0,500) || item.title)
  const tags = item.tags?.length ? item.tags : ['#Shorts',...(item.title.match(/[\p{L}\p{N}]+/gu)??[]).slice(0,3).map(s=>'#'+s)]
  return {from,to,captions,description,tags}
}

async function captionBand() {
  // 9:4 spans the bottom quarter of a 9:16 output, including gaps between cues.
  const canvas=new OffscreenCanvas(9,4)
  const pen=canvas.getContext('2d')!
  pen.fillStyle='#101917'
  pen.fillRect(0,0,9,4)
  return new File([await canvas.convertToBlob()],'caption-band.png',{type:'image/png'})
}

export async function exportShorts(entries:Entry[],words:AllWords,{cover,track,zoom,style}:{cover:boolean,track:boolean|'auto',zoom:boolean,style:string},signal:AbortSignal,
  tell:(message:string)=>void,t:(ko:string,en:string)=>string) {
  if (style!=='box' && style!=='outline' && style!=='mint') throw Error("Invalid caption style")
  const files:Record<string,Uint8Array> = {}
  let total = 0, centered = 0
  const posts = []
  const band=cover?await captionBand():undefined
  for (const [i,entry] of entries.entries()) {
    signal.throwIfAborted()
    const {video,item,piece} = entry
    const {file}=video
    const {from,to,captions,description,tags} = details(entry,words,style)
    const name = 'short-'+String(i+1).padStart(2,'0')+'.mp4'
    const prefix = (i+1)+' / '+entries.length+' · '
    tell(prefix+item.title)
    const pushIns = zoom ? await scenes(file,from,to,signal) : undefined
    let follow:number[]|undefined
    if (track) {
      try {
        const cuts=pushIns ?? await scenes(file,from,to,signal)
        const points=await trackFaces(video,from,to,signal,cuts)
        if (points) follow=steady(points,cuts)
      } catch(error) {
        signal.throwIfAborted()
        if(track!=='auto')throw error
      }
    }
    if (track && !follow) centered++
    signal.throwIfAborted()
    const insets=band?[{file:band,at:0,duration:to-from,scale:100,x:50,y:100,opacity:100}]:[]
    const job = save({clips:[{file,from,to,captions,volume:piece.volume}],insets,background:[],
      view:{...original,ratio:'portrait',follow,pushIns},to:name,collect:true},p=>tell(prefix+Math.round(p*100)+'%'))
    signal.addEventListener('abort',job.stop,{once:true})
    const result = await job.done.finally(()=>signal.removeEventListener('abort',job.stop))
    if (!result?.file) throw Error('No output')
    total += result.file.size
    if (total>256*1024*1024) throw Error(t('ZIP 용량 제한 256 MiB 초과','ZIP limit exceeded (256 MiB)'))
    files[name] = new Uint8Array(await result.file.arrayBuffer())
    posts.push({file:name,title:item.title,description,tags,from,to,piece:piece.id,tracked:!!follow,style,pushIns})
  }
  signal.throwIfAborted()
  files['posts.json'] = new TextEncoder().encode(JSON.stringify(posts,null,2))
  download('shorts.zip',new Blob([zipSync(files,{level:0}) as Uint8Array<ArrayBuffer>],{type:'application/zip'}))
  tell(t('ZIP 준비 완료','ZIP ready')+(centered ? t(' · 중앙 구도 ',' · Centered ')+centered : ''))
  return centered
}
