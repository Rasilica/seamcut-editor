import {trimmed} from './mix.ts'
import { crossfade } from './automation.ts'
import { splitAudio } from './split-audio.ts'
import { alter, nextKept, partOf, type planOf } from 'seamcut-timeline'
import { measureAudio, soundLengths } from './background.ts'
import type { Work } from './keep.ts'
import type { Video } from './video.ts'

const ko = document.documentElement.lang === 'ko'
const button = document.querySelector<HTMLButtonElement>('#main-audio')!

export function mainAudio(work: Work, index: number, videoOf: (piece: Work['edit'][number]) => Video, plan: ReturnType<typeof planOf>,
  fixed: boolean, apply: (patch: Partial<Work>) => void, tell: (s:string)=>void) {
  const piece = work.edit[index]!
  const video = videoOf(piece)
  const layer = work.background.find(a => a.mainId === piece.id)
  const part = partOf(plan, piece)
  button.textContent = layer ? (ko ? '원음 다시 연결' : 'Relink audio') : (ko ? '원음 분리' : 'Detach audio')
  const reason = layer?.locked ? (ko ? '먼저 오디오 잠금을 해제하세요.' : 'Unlock audio first.')
    : layer ? (ko ? '음량을 유지하고 위치와 길이를 본편에 맞춥니다.' : 'Keep gain and reset timing to the main clip.')
    : video.origin || video.source.audio.length !== 1 || work.view.speed !== 1 || fixed
      ? (ko ? '음성 트랙 하나가 있는 원본을 1배속에서 사용하세요.' : 'Requires one audio track at original speed.')
    : work.background.length >= 128 ? (ko ? '오디오 트랙 한도입니다.' : 'Audio limit reached.') : ''
  button.title = reason
  button.disabled = !part || (layer ? !!layer.locked : !!reason)
  button.onclick = async () => {
    if (!part || button.disabled) return
    if (layer) {
      apply({edit:alter(work.edit,index,{volume:layer.off ? 0 : trimmed(layer)}),
        background:work.background.filter(a=>a!==layer)})
      return
    }
    const {file} = video
    const at = part.at + (piece.from - part.from)
    button.disabled = true
    const action = button.onclick
    try {
      await measureAudio(file)
      if (action !== button.onclick) return
      const duration = Math.min(piece.to,soundLengths.get(file)!) - piece.from
      if (duration <= 0) throw new Error('Empty audio interval')
      apply({edit:alter(work.edit,index,{volume:0}),background:[...work.background,
        {file,at,offset:piece.from,duration,volume:piece.volume ?? 1,mainId:piece.id}]})
    } catch {
      if (action !== button.onclick) return
      button.disabled = false
      tell(ko ? '이 구간의 원음을 읽을 수 없습니다.' : 'Cannot read audio for this clip.')
    }
  }
  const nextIndex = nextKept(work.edit,index+1) ?? -1
  const next = work.edit[nextIndex]
  cuts.hidden = !part || !next
  const action = button.onclick
  if (part && next) {
    const other = videoOf(next)
    const following = partOf(plan,next)
    const blocked = layer || work.background.some(a=>a.mainId===next.id) || work.background.length > 126 ||
      reason || other.origin || other.source.audio.length !== 1 || piece.begin || next.begin || next.end ||
      piece.volume === 0 || next.volume === 0 || part.soundIn || part.soundOut || following?.soundOut
    cuts.title = blocked ? (ko ? '전환 효과 없이 원음이 연결된 1배속 조각 두 개가 필요합니다.'
      : 'Requires two original-speed clips with attached audio and no transitions.') : ''
    fade.disabled = early.disabled = late.disabled = seconds.disabled = !!blocked
    fade.onclick = early.onclick = late.onclick = async event => {
      if (!seconds.reportValidity() || !seconds.value) return
      const isFade = event.currentTarget === fade
      const delta = seconds.valueAsNumber * (event.currentTarget === early ? -1 : 1)
      fade.disabled = early.disabled = late.disabled = true
      try {
        for (const file of [video.file,other.file]) if (!soundLengths.has(file)) await measureAudio(file)
        if (button.onclick !== action) return
        const timing = (isFade ? crossfade : splitAudio)(piece,next,part.at + (piece.from-part.from),delta,
          soundLengths.get(video.file)!,soundLengths.get(other.file)!)
        if (!timing) return tell(ko ? '원음 여유가 부족합니다. 길이를 줄이거나 원본의 앞뒤를 더 남겨 주세요.'
          : 'Not enough source audio. Shorten the cut or leave more source material.')
        const edit = alter(alter(work.edit,index,{volume:0}),nextIndex,{volume:0})
        apply({edit,background:[...work.background,
          {...timing[0],file:video.file,volume:piece.volume ?? 1,mainId:piece.id},
          {...timing[1],file:other.file,volume:next.volume ?? 1,mainId:next.id}]})
      } catch (error) {
        console.warn(error)
        if (button.onclick === action) tell(ko ? '원음을 읽지 못했습니다.' : 'Could not read audio.')
      } finally {
        if (button.onclick === action) fade.disabled = early.disabled = late.disabled = false
      }
    }
  }
  return !!layer
}

const cuts = document.getElementById('split-sound')!
const fade = document.querySelector<HTMLButtonElement>('#crossfade')!
fade.textContent = ko ? '크로스페이드' : 'Crossfade'
fade.title = ko ? '경계 양쪽 원음을 겹쳐 부드럽게 전환' : 'Overlap and fade audio across the cut'
const early = document.querySelector<HTMLButtonElement>('#j-cut')!
const late = document.querySelector<HTMLButtonElement>('#l-cut')!
const seconds = document.querySelector<HTMLInputElement>('#cut-seconds')!
early.textContent = ko ? 'J컷' : 'J-cut'
late.textContent = ko ? 'L컷' : 'L-cut'
early.title = ko ? '다음 조각의 원음을 먼저 시작' : 'Start the next clip’s audio early'
late.title = ko ? '현재 조각의 원음을 더 길게 유지' : 'Extend the current clip’s audio'
document.getElementById('cut-unit')!.textContent = ko ? '초' : 's'
seconds.required = true
seconds.setAttribute('aria-label',ko ? '오디오 전환 길이(초)' : 'Split edit duration (seconds)')
