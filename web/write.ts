// What the words at the needle say, where and how large they are, and how they get into the video.
import { checkStyle, PLACES, SIZES } from 'seamcut/editor'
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
export const isWriting = (target: EventTarget | null): boolean => target instanceof Element && target.matches('textarea, [type=number], #find-words input')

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
    const ko=document.documentElement.lang==='ko'
    const status=document.createElement('span')
    status.role='status'
    const storage='seamcut.caption.style.v1'
    const fields={place:this.place,size:this.size,font:this.font,color:this.color,backdrop:this.backdrop,animation:this.animation}
    for(const save of [true,false]){
      const button=document.createElement('button')
      button.type='button'
      button.textContent=save?(ko?'스타일 저장':'Save style'):(ko?'스타일 적용':'Apply style')
      button.onclick=()=>{
        try{
          if(save) localStorage.setItem(storage,JSON.stringify(Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]))))
          else{
            const saved=JSON.parse(localStorage.getItem(storage)??'null')
            const style=Object.fromEntries(Object.keys(fields).map(k=>[k,saved[k]]))
            if(!Object.values(style).every(v=>typeof v==='string')) throw Error()
            checkStyle({...style,from:0,to:1,text:''})
            on.restyle(style)
          }
          status.textContent=save?(ko?'저장됨':'Saved'):(ko?'적용됨':'Applied')
        }catch{status.textContent=ko?'저장된 스타일과 브라우저 저장 권한을 확인하세요.':'Check saved style and browser storage.'}
      }
      this.all.append(button)
    }
    this.all.append(status)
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
