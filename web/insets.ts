import { direct } from './direct.ts'
import { lengths } from './timing.ts'
import { bindDrop, ask, identify } from './files.ts'
import { clock } from 'seamcut-timeline'
import { localTime, poseAt, removeKey, sameTime, setKey, type Pose, inRange, source, Stack, type Inset } from 'seamcut-compose'

type Styled = Inset & {blend?:string;shape?:string;ease?:string}
type Layers = readonly Inset[]
interface Editor {
  current(): object
  time(): number
  pause(): void
  seek(time: number): Promise<void>
  change(layers: Layers, key?: string): void
  tell(message: string): void
  text: Record<string, string>
}

export class Insets {
  private readonly panel = document.getElementById('insets')!
  private readonly add = document.getElementById('add-inset') as HTMLButtonElement
  private allowed = false
  private adding = false
  private readonly canvas = document.createElement('canvas')
  private readonly buffer = document.createElement('canvas')
  private readonly stack = new Stack()
  private readonly surfaces: HTMLCanvasElement[] = []
  private trimSurfaces(count:number) {
    for(const extra of this.surfaces.splice(count)) extra.remove()
  }
  private readonly editor: Editor
  private layers: Layers = []
  private end = 0
  private time = 0
  private selected?: { index: number; frame: number; time: number }
  private pending = false
  private busy = false

  constructor(editor: Editor) {
    this.editor = editor
    direct(() => this.layers, i => this.editTime(i, this.editor.time()), (i, pose, time) => {
      const layer = this.layers[i]!
      const next = layer.keys?.length ? setKey(layer, time, pose) : { ...layer, ...pose }
      editor.change(this.layers.with(i, next))
    })
    this.canvas.width = 0
    this.canvas.id = 'inset-preview'
    this.canvas.setAttribute('aria-hidden', 'true')
    document.getElementById('picture')!.append(this.canvas)
    new ResizeObserver(() => this.follow(this.time)).observe(this.canvas)
    const insert = async (dropped?: File[]) => {
      if (this.add.disabled) return
      editor.pause()
      const before = editor.current()
      const at = Math.round(editor.time() * 100) / 100
      this.adding = this.add.disabled = true
      try {
        const files = dropped ? await Promise.all(dropped.map(identify)) : await ask(document.getElementById('inset-file') as HTMLInputElement)
        const added: Inset[] = []
        for (const file of files) {
          const item = await source(file)
          const duration = Math.max(.01, Math.ceil(Math.min(this.end - at, item.length) * 100) / 100)
          lengths.set(file, item.length)
          await item.close()
          added.push({ file, at, duration, scale: 30, x: 100, y: 100, opacity: 100 })
        }
        if (!added.length) return
        if (editor.current() !== before) return editor.tell(editor.text.timelineChanged!)
        editor.tell('')
        editor.change([...this.layers, ...added])
      } catch {
        if (before === editor.current()) editor.tell(editor.text.insetFailed!)
      } finally {
        this.adding = false
        this.add.disabled = !this.allowed
      }
    }
    this.add.onclick = () => insert()
    bindDrop(document.getElementById('drop-video')!, files => void insert(files))
  }

  allow(allowed: boolean): void {
    this.allowed = allowed
    this.add.disabled = this.adding || !allowed
  }

  show(layers: Layers, end: number): void {
    const changedEnd = end !== this.end
    this.end = end
    document.getElementById('outside-inset')!.hidden = !layers.some(layer => layer.at >= end)
    if (layers === this.layers && !changedEnd) return
    const rebuild = layers.length !== this.layers.length || layers.some(({ file }, i) => this.layers[i]?.file !== file)
    this.layers = layers
    this.panel.hidden = !layers.length
    if (rebuild) {
      for (const row of this.panel.querySelectorAll('fieldset')) row.remove()
      layers.forEach(({ file }, i) => this.addRow(file, i))
    }
    this.panel.querySelectorAll('fieldset').forEach((row, i) => {
      row.disabled = !!layers[i]!.locked
      row.querySelector<HTMLInputElement>('[name=locked]')!.checked = row.disabled
      row.querySelector<HTMLInputElement>('[name=off]')!.checked = !!layers[i]!.off
      const layer = layers[i]!
      for (const input of row.querySelectorAll<HTMLInputElement>('input[type=number]'))
        input.value = String(layer[input.name as 'at' | 'duration'])
      row.querySelector<HTMLSelectElement>('[name=chroma]')!.value = layer.chroma ?? ''
      const list = row.querySelector<HTMLSelectElement>('.motion select')!
      for(const key of ['blend','shape','ease'] as const){
        const control=row.querySelector<HTMLSelectElement>('[name='+key+']')!
        control.value=(layer as Styled)[key]??control.options[0]!.value
      }
      row.querySelector<HTMLSelectElement>('[name=motionPreset]')!.disabled=!!layer.keys?.length
      const keys = layer.keys ?? []
      list.hidden = row.querySelector<HTMLElement>('.freeze')!.hidden = !keys.length
      list.replaceChildren(list.options[0]!, ...keys.map(key => {
        const time = layer.at + key.time - (layer.offset ?? 0)
        const option = new Option(clock(Math.max(0, time), 3), String(time))
        option.disabled = !this.active(layer, time)
        return option
      }))
    })
    this.follow(this.editor.time(), true)
  }

  private active(layer: Inset, time: number): boolean {
    return time < this.end && inRange(layer, time, lengths.get(layer.file) ?? Infinity)
  }

  // A moved key may fall between frames. Keep editing the chosen key while on its frame.
  private editTime(i: number, frame: number): number {
    const choice = this.selected
    return choice?.index === i && sameTime(choice.frame, frame) ? choice.time : frame
  }

  private updateRow(row: HTMLFieldSetElement, i: number): void {
    const layer = this.layers[i]!
    const time = this.editTime(i, this.time)
    const active = this.active(layer, time)
    const local = localTime(layer, time)
    const index = layer.keys?.findIndex(key => sameTime(key.time, local)) ?? -1
    const button = row.querySelector<HTMLButtonElement>('.key')!
    button.disabled = !active
    button.textContent = this.editor.text[index < 0 ? 'addKey' : 'removeKey']!
    button.setAttribute('aria-pressed', String(index >= 0))
    row.querySelector<HTMLSelectElement>('.motion select')!.selectedIndex = index + 1
    const pose = poseAt(layer, time)
    for (const input of row.querySelectorAll<HTMLInputElement>('input[type=range]')) {
      input.disabled = !!layer.keys?.length && !active
      input.value = String(Math.round(pose[input.name as keyof Pose]))
      input.nextElementSibling!.textContent = input.value + (input.name === 'rotate' ? '°' : '%')
    }
  }

  private addRow(file: File, i: number): void {
    const row = this.panel.querySelector('template')!.content.firstElementChild!.cloneNode(true) as HTMLFieldSetElement
    row.querySelector('legend span')!.textContent = (i + 1) + ' · ' + file.name
    const change = (layer: Inset, key?: string) => this.editor.change(this.layers.with(i, layer), key)
    row.querySelector<HTMLButtonElement>('.key')!.onclick = () => {
      const layer = this.layers[i]!
      const time = this.editTime(i, this.editor.time())
      if (!this.active(layer, time)) return
      const exists = layer.keys?.some(key => sameTime(key.time, localTime(layer, time)))
      change(exists ? removeKey(layer, time) : setKey(layer, time, poseAt(layer, time)))
    }
    row.querySelector<HTMLButtonElement>('.freeze')!.onclick = () => {
      const layer = this.layers[i]!
      change({ ...layer, ...poseAt(layer, this.editor.time()), keys: [] })
    }
    const chroma = row.querySelector<HTMLSelectElement>('[name=chroma]')!
    for(const key of ['blend','shape','ease'] as const){
      const control=row.querySelector<HTMLSelectElement>('[name='+key+']')!
      control.onchange=()=>change({...this.layers[i]!,[key]:control.value})
    }
    const motion=row.querySelector<HTMLSelectElement>('[name=motionPreset]')!
    motion.onchange=()=>{
      const layer=this.layers[i]!
      const name=motion.value
      motion.value=''
      if(!name || layer.keys?.length) return
      const pose=poseAt(layer,layer.at)
      const start=name==='riseFade'?{opacity:0,y:Math.min(100,pose.y+12)}:name==='slide'?{x:pose.x>50?0:100}:name==='fade'?{opacity:0}:{scale:Math.max(1,pose.scale*.6)}
      const time=layer.offset??0
      const next:Styled={...layer,ease:name==='riseFade'?'smoother':'smooth',keys:[{...pose,...start,time},{...pose,time:time+Math.min(layer.duration,1)}]}
      change(next)
    }
    chroma.onchange = () => change({ ...this.layers[i]!, chroma: chroma.value as Inset['chroma'] || undefined })
    const list = row.querySelector<HTMLSelectElement>('.motion select')!
    list.onchange = async () => {
      const layer = this.layers[i]!
      this.selected = undefined
      if (list.value) {
        const time = Number(list.value)
        this.editor.pause()
        await this.editor.seek(time)
        if (this.layers[i] !== layer) return
        this.selected = { index: i, frame: this.editor.time(), time }
      }
      this.updateRow(row, i)
    }
    for (const input of row.querySelectorAll<HTMLInputElement>('input:not([type=checkbox])')) {
      const range = input.type === 'range'
      input[range ? 'oninput' : 'onchange'] = () => {
        const layer = this.layers[i]!
        const time = this.editTime(i, this.editor.time())
        const key = input.name
        if (!input.value || !input.validity.valid) {
          input.value = String(layer[key as 'at' | 'duration'])
          return
        }
        const patch = { [key]: input.valueAsNumber }
        if (range && layer.keys?.length) {
          if (this.active(layer, time)) change(setKey(layer, time, { ...poseAt(layer, time), ...patch }), 'inset ' + i + key + time)
        } else change({ ...layer, ...patch }, range ? 'inset ' + i + key : undefined)
      }
    }
    for (const name of ['locked', 'off'] as const) {
      const input = row.querySelector<HTMLInputElement>('[name=' + name + ']')!
      input.onchange = () => change({ ...this.layers[i]!, [name]: input.checked })
    }
    row.querySelector('button')!.onclick = () => this.editor.change(this.layers.filter((_, index) => index !== i))
    this.panel.append(row)
  }

  follow(time: number, changed = false): void {
    this.time = time
    const choice = this.selected
    const layer = choice && this.layers[choice.index]
    if (choice && (!sameTime(choice.frame, time) || !layer?.keys?.some(k => sameTime(k.time, localTime(layer, choice.time)))))
      this.selected = undefined
    if (!changed && !this.layers.length) return
    this.panel.querySelectorAll('fieldset').forEach((row, i) => this.updateRow(row, i))
    this.pending = true
    if (!this.busy) void this.paint()
  }

  /** Only present a complete stack. Coalesce seeks while a frame is decoding. */
  private async paint(): Promise<void> {
    this.busy = true
    const canvas = this.canvas
    try {
      while (this.pending) {
        this.pending = false
        const layers = this.layers
        if (!layers.length) {
          this.trimSurfaces(0)
          canvas.width = this.buffer.width = 0
          await this.stack.close()
          continue
        }
        const w = Math.round(canvas.clientWidth * devicePixelRatio)
        const h = Math.round(canvas.clientHeight * devicePixelRatio)
        if (!w || !h) continue
        const buffer = this.buffer
        if (buffer.width !== w || buffer.height !== h) Object.assign(buffer, { width: w, height: h })
        const pen = buffer.getContext('2d')!
        pen.clearRect(0, 0, w, h)
        const separate = layers.some((a:Styled)=>a.blend && a.blend!=='normal')
        let count=0
        const surface=(blend='normal')=>{
          let target=this.surfaces[count]
          if(!target){
            target=document.createElement('canvas')
            target.className='blend-preview'
            target.setAttribute('aria-hidden','true')
            ;(this.surfaces.at(-1)??canvas).after(target)
            this.surfaces.push(target)
          }
          count++
          if(target.width!==w || target.height!==h) Object.assign(target,{width:w,height:h})
          target.style.mixBlendMode=blend
          const ctx=target.getContext('2d')!
          ctx.clearRect(0,0,w,h)
          return ctx
        }
        // The browser composites each surface over the video underneath.
        const stack=this.stack as Stack & {paint(ctx:CanvasRenderingContext2D,items:Layers,t:number,s?:typeof surface):Promise<void>}
        await stack.paint(pen,layers,this.time,separate?surface:undefined)
        this.trimSurfaces(count)
        if (layers !== this.layers) continue
        if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
        const display = canvas.getContext('2d')!
        display.clearRect(0, 0, w, h)
        display.drawImage(buffer, 0, 0)
      }
    } catch {
      this.editor.tell(this.editor.text.insetFailed!)
      await this.stack.close()
    } finally {
      this.busy = false
    }
  }
}
