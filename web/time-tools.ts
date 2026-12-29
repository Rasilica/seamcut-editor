import {stemFile} from './stems.ts'
import {measureAudio, type Layer} from './background.ts'
import type {Work} from './keep.ts'
import { derive } from './derive.ts'
import { placeAt } from 'seamcut-timeline'
import { held, substitute, type Step } from './retime.ts'
import { openVideo, type Video } from './video.ts'

interface Editor {
  current(): Work
  start(index:number):number
  time(): number
  videos(): readonly Video[]
  refresh(): void
  pause(): void
  tell(message: string): void
  text: Record<string, string>
  apply(video: Video, next: ReturnType<typeof substitute>, layers:Layer[]): boolean
}

export function timeTools(editor: Editor) {
  const mode = document.getElementById('time-mode') as HTMLSelectElement
  const apply = document.getElementById('apply-time') as HTMLButtonElement
  const stop = document.getElementById('stop-time') as HTMLButtonElement
  const progress = document.getElementById('time-progress') as HTMLProgressElement
  const { tell, text } = editor
  const pair = document.getElementById('pair-levels')!
  const levels = pair.querySelectorAll('input')
  const warning = pair.querySelector('strong')!
  const update = () => {
    pair.hidden = mode.value !== 'mix' && mode.value !== 'split'
    warning.hidden = levels[0]!.valueAsNumber + levels[1]!.valueAsNumber <= 100
  }
  mode.onchange = pair.oninput = update
  apply.onclick = async () => {
    const before = editor.current()
    const { index, time } = placeAt(before.edit, editor.time())
    const piece = before.edit[index]
    if (!piece || piece.isRemoved || !progress.hidden) return
    const video = editor.videos()[piece.source]!
    const split = mode.value === 'split'
    const mixing = split || mode.value === 'mix'
    if(split && (video.origin || before.view.speed!==1 || before.background.length>126 || piece.begin || piece.end))
      return tell(text.mixNote!)
    if (mixing) {
      if (Array.from(levels).some(input => !input.reportValidity())) return
      const tracks = video.source.audio
      if (tracks.length !== 2) return tell(text.mixNote!)
    }
    editor.pause()
    const control = new AbortController()
    stop.onclick = () => control.abort()
    progress.value = 0
    stop.hidden = progress.hidden = false
    mode.disabled = apply.disabled = true
    tell(text.preparing!)
    try {
      const gains=[levels[0]!.valueAsNumber/100, levels[1]!.valueAsNumber/100] as const
      const layers:Layer[]=[]
      if(split){
        const at=editor.start(index)
        for(const track of [0,1] as const){
          const file=await stemFile(video,{track,from:piece.from,to:piece.to},n=>{progress.value=(track+n)/3},control.signal)
          await measureAudio(file)
          if(before!==editor.current() || control.signal.aborted) return tell(text.stoppedTime!)
          layers.push({file,stemId:piece.id,at,duration:piece.to-piece.from,volume:gains[track]*(piece.volume??1)})
        }
      }
      const action: Step = { from: piece.from, to: piece.to, mode: split ? 'mix' : mode.value as Step['mode'],
        ...(mixing && { levels: split ? [0,0] as const : gains }) }
      const step = held(action) ? { ...action, from: Math.max(piece.from, (await video.single.at(time)).timestamp) } : action
      const result = await derive(video, step, value => { progress.value = split ? (2+value)/3 : value }, control.signal)
      const made = await openVideo(result, editor.refresh)
      if (!made) throw new Error('Cannot preview this piece')
      if (before !== editor.current() || control.signal.aborted) {
        made.source.input.dispose()
        return tell(text.stoppedTime!)
      }
      if(!editor.apply(made, substitute(before.edit, before.words, index, editor.videos().length, step),layers)){ made.source.input.dispose(); return }
      const resized = made.width < video.width || made.height < video.height
      tell(resized ? text.timeScaled + ' ' + made.width + '×' + made.height + '. ' + text.timeReady : text.timeReady!)
    } catch (error) {
      if (!control.signal.aborted) console.warn(error)
      tell(control.signal.aborted ? text.stoppedTime! : mixing ? text.timeFailed + " " + text.mixNote : text.timeFailed!)
    } finally {
      stop.hidden = progress.hidden = true
      mode.disabled = apply.disabled = false
    }
  }
}
