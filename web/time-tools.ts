import { derive } from './derive.ts'
import { placeAt, type Edit } from 'seamcut-timeline'
import { held, substitute, type Step } from './retime.ts'
import { openVideo, type Video } from './video.ts'
import type { AllWords } from './words.ts'

interface State { readonly edit: Edit; readonly words: AllWords }
interface Editor {
  current(): State
  time(): number
  videos(): readonly Video[]
  refresh(): void
  pause(): void
  tell(message: string): void
  text: Record<string, string>
  apply(video: Video, next: ReturnType<typeof substitute>): void
}

export function timeTools(editor: Editor) {
  const mode = document.getElementById('time-mode') as HTMLSelectElement
  const apply = document.getElementById('apply-time') as HTMLButtonElement
  const stop = document.getElementById('stop-time') as HTMLButtonElement
  const progress = document.getElementById('time-progress') as HTMLProgressElement
  const { tell, text } = editor
  apply.onclick = async () => {
    const before = editor.current()
    const { index, time } = placeAt(before.edit, editor.time())
    const piece = before.edit[index]
    if (!piece || piece.isRemoved || !progress.hidden) return
    const video = editor.videos()[piece.source]!
    editor.pause()
    const control = new AbortController()
    stop.onclick = () => control.abort()
    progress.value = 0
    stop.hidden = progress.hidden = false
    mode.disabled = apply.disabled = true
    tell(text.preparing!)
    try {
      const action: Step = { from: piece.from, to: piece.to, mode: mode.value as Step['mode'] }
      const step = held(action) ? { ...action, from: Math.max(piece.from, (await video.single.at(time)).timestamp) } : action
      const result = await derive(video, step, value => { progress.value = value }, control.signal)
      const made = await openVideo(result, editor.refresh)
      if (!made) throw new Error('Cannot preview this piece')
      if (before !== editor.current() || control.signal.aborted) {
        made.source.input.dispose()
        return tell(text.stoppedTime!)
      }
      editor.apply(made, substitute(before.edit, before.words, index, editor.videos().length, step))
      tell(text.timeReady!)
    } catch (error) {
      if (!control.signal.aborted) console.warn(error)
      tell(control.signal.aborted ? text.stoppedTime! : text.timeFailed!)
    } finally {
      stop.hidden = progress.hidden = true
      mode.disabled = apply.disabled = false
    }
  }
}
