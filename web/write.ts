// What the words at the needle say, where and how large they are, and how they get into the video.
import { PLACES, SIZES } from 'seamcut/editor'
import type { Style, Words } from './words.ts'

export interface OnWrite {
  reword(change: Pick<Words, 'text'>): void
  /** All words from the same file change together. */
  restyle(change: Style): void
  last(seconds: number): void
  erase(): void
  eraseFile(): void
  /** Goes back to the bar of these words. */
  leave(): void
}

const element = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E
const select = (id: string): HTMLSelectElement => element<HTMLSelectElement>(id)
const DIGITS = 2

/** Whether keys are for a field with text. */
export const isWriting = (target: EventTarget | null): boolean => target instanceof Element && target.matches('textarea, [type=number]')

export class Write {
  private readonly all = element<HTMLFieldSetElement>('words')
  private readonly text = element<HTMLTextAreaElement>('text')
  private readonly place = select('place')
  private readonly size = select('size')
  private readonly font = select('letter-font')
  private readonly color = element<HTMLInputElement>('letter-color')
  private readonly backdrop = select('backdrop')
  private readonly animation = select('animation')
  private readonly way = select('way')
  private readonly length = element<HTMLInputElement>('length')

  constructor(on: OnWrite) {
    this.text.oninput = () => on.reword({ text: this.text.value })
    this.place.onchange = () => on.restyle({ place: PLACES.find(place => place === this.place.value) })
    this.size.onchange = () => on.restyle({ size: this.size.value as keyof typeof SIZES })
    this.font.onchange = () => on.restyle({ font: this.font.value as Style['font'] })
    this.color.onchange = () => on.restyle({ color: this.color.value })
    this.backdrop.onchange = () => on.restyle({ backdrop: this.backdrop.value as Style['backdrop'] })
    this.animation.onchange = () => on.restyle({ animation: this.animation.value as Style['animation'] })
    this.way.onchange = () => on.restyle({ isTrack: this.way.value === 'track' })
    this.length.oninput = () => { if (this.length.valueAsNumber > 0) on.last(this.length.valueAsNumber) }
    element('erase').onclick = on.erase
    element('erase-file').onclick = on.eraseFile
    this.all.addEventListener('keydown', event => {
      // While Korean, Japanese or Chinese is written, this key belongs to the program that puts the letters together.
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || !isWriting(event.target)) return
      event.preventDefault()
      on.leave()
    })
  }

  /** Without words, there is nothing to change at the needle. */
  show(words: Words | null, canDraw: boolean): void {
    this.all.disabled = !words
    const { text = '', place = 'bottom', size = 'small', isTrack = false, from = 0, to = 0, file } = words ?? {}
    // Setting the same text again would disturb what is just being written.
    if (this.text.value !== text) this.text.value = text
    this.place.value = place
    this.size.value = size
    this.way.value = isTrack ? 'track' : 'drawn'
    this.way.options[0]!.disabled = !canDraw
    this.font.value = words?.font ?? 'sans'
    this.color.value = words?.color ?? '#ffffff'
    this.animation.value = words?.animation ?? 'none'
    this.backdrop.value = words?.backdrop ?? 'outline'
    for (const input of [this.place, this.size, this.font, this.color, this.animation, this.backdrop]) input.disabled = isTrack
    const isTyped = document.activeElement === this.length
    if (!isTyped) this.length.value = words ? String(Number((to - from).toFixed(DIGITS))) : ''
    element('erase-file').hidden = file === undefined
  }

  focus(): void {
    this.text.focus()
    this.text.select()
  }
}
