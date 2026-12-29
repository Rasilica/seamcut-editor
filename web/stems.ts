import type { Stem } from './dual.ts'
import type { Chosen } from './files.ts'
import { save } from './save.ts'

export const originals=new WeakMap<File,{source:Chosen;stem:Stem}>()

export async function stemFile(source:Chosen,stem:Stem,progress=(_n:number)=>{},signal?:AbortSignal){
  signal?.throwIfAborted()
  const job=save({file:source.file,step:{...stem,mode:'stem'}},progress)
  signal?.addEventListener('abort',job.stop,{once:true})
  const result=await job.done.finally(()=>signal?.removeEventListener('abort',job.stop))
  if(!result?.file) throw new DOMException('Stopped','AbortError')
  const file=new File([result.file],'CH'+(stem.track+1)+' · '+source.file.name+'.m4a',{type:'audio/mp4'})
  originals.set(file,{source:{file:source.file,handle:source.handle},stem})
  return file
}
