import {save,type Saving} from './save.ts'
import type {Video} from './video.ts'
import {canPlay} from './stage.ts'

export function previewProxy(current:()=>Video, close:()=>void, refresh:()=>void, tell:(message:string)=>void){
  const button=document.querySelector<HTMLButtonElement>('#proxy')!
  const ko=document.documentElement.lang==='ko'
  const label=button.textContent
  let task:Saving|undefined
  let active:{video:Video,file:File}|undefined
  function clear(){
    task?.stop()
    task?.release()
    task=active=undefined
    button.dataset.mode='off'
    button.setAttribute('aria-pressed','false')
    button.textContent=label
    button.title=''
  }
  button.onclick=async()=>{
    if(task){
      const restore=!!active
      if(restore) close()
      clear()
      if(restore) refresh()
      return
    }
    const video=current()
    if(!video) return
    button.title=video.file.name
    button.dataset.mode='busy'
    const progress=(n:number)=>{button.textContent=(ko?'프록시 취소 ':'Cancel proxy ')+Math.floor(n*100)+'%'}
    progress(0)
    let job:Saving|undefined
    try {
      job=task=save({file:video.file,step:{mode:'proxy',from:0,to:video.length}},progress)
      const result=await job.done
      if(task!==job || !result?.file) return
      const file=new File([result.file],'preview.mp4',{type:'video/mp4'})
      const playable=await canPlay(file)
      if(task!==job) return
      if(!playable) throw Error('Proxy playback unavailable')
      close()
      active={video,file}
      button.dataset.mode='ready'
      button.setAttribute('aria-pressed','true')
      button.textContent=ko?'프록시 해제':'Remove proxy'
      refresh()
    } catch(error){
      if(task!==job) return
      console.warn('Preview proxy',error)
      clear()
      tell(ko?'프록시 생성 실패 · 원본을 유지합니다. 브라우저 저장 공간과 코덱을 확인하세요.':'Proxy failed. Keeping original. Check storage and codec support.')
    }
  }
  return {clear,file:(video:Video)=>active?.video===video?active.file:video.file}
}
