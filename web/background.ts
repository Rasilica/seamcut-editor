import { showGain } from './gain-panel.ts'
import { gainAt, type GainKey } from './automation.ts'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { audioOf, type Background } from 'seamcut/editor'
export const soundLengths = new WeakMap<File, number>()
import { bindDrop, ask, identify } from './files.ts'
import { soloing, trimmed } from './mix.ts'
import { Gains } from './gains.ts'

export type Layer = Background & { readonly file: File; readonly locked?: boolean; readonly off?: boolean; readonly group?: number; readonly row?: number; readonly link?: number; readonly eq?:import('./tone.ts').EQ; readonly mixGain?:number; readonly gainKeys?: readonly GainKey[]; readonly stemId?:number; readonly skipped?:boolean; readonly mainId?: number; readonly solo?: boolean }
type Layers = readonly Layer[]

interface Editor {
  detect(layer:Layer,current:()=>boolean):Promise<readonly GainKey[]>
  current(): object
  time(): number
  pause(): void
  change(layers: Layers, key?: string): void
  tell(message: string): void
  text: Record<string, string>
}

export async function measureAudio(file: File): Promise<void> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const track = await audioOf(input)
    const length = await track.computeDuration() - Math.max(0, await track.getFirstTimestamp())
    if (!Number.isFinite(length) || length <= 0) throw new Error('Empty audio')
    soundLengths.set(file, length)
  } finally {
    input.dispose()
  }
}

/** The added sounds follow the clock of the finished video, including overlaps. */
export class BackgroundPanel {
  private readonly panel = document.getElementById('background')!
  private readonly template = this.panel.querySelector('template')!
  private readonly editor: Editor
  private layers: Layers = []
  private readonly gains = new Gains()
  private players: HTMLAudioElement[] = []
  private muted = true
  private ready = false

  constructor(editor: Editor) {
    this.editor = editor
    const button = document.getElementById('add-audio') as HTMLButtonElement
    const insert = async (dropped?: File[]) => {
      if (button.disabled) return
      editor.pause()
      const before = editor.current()
      const at = Math.round(editor.time() * 100) / 100
      button.disabled = true
      try {
        const files = dropped ? await Promise.all(dropped.map(identify)) : await ask(document.getElementById('audio-file') as HTMLInputElement)
        for (const file of files) await measureAudio(file)
        if (!files.length) return
        if (editor.current() !== before) return editor.tell(editor.text.timelineChanged!)
        editor.change([...this.layers, ...files.map(file => ({ file, at, duration:soundLengths.get(file)!, volume: 0.3 }))])
        editor.tell('')
      } catch {
        if (before === editor.current()) editor.tell(editor.text.audioFailed!)
      } finally {
        button.disabled = false
      }
    }
    button.onclick = () => insert()
    bindDrop(document.getElementById('drop-audio')!, files => void insert(files))
  }

  show(layers: Layers, end: number): void {
    document.getElementById('outside-audio')!.hidden = !layers.some(layer => layer.at >= end)
    if (layers === this.layers) return
    const rebuild = layers.length !== this.layers.length || layers.some(({ file }, i) => this.layers[i]?.file !== file)
    this.layers = layers
    this.players.forEach((p,i)=>this.gains.tone(p,layers[i]?.eq))
    this.panel.hidden = !layers.length
    if (rebuild) {
      this.clear()
      for (const row of this.panel.querySelectorAll('fieldset')) row.remove()
      layers.forEach(({ file }, i) => this.addRow(file, i))
    }
    this.panel.querySelectorAll('fieldset').forEach((row, i) => {
      showGain(row,layers[i]!,gainKeys=>this.editor.change(this.layers.with(i,{...this.layers[i]!,gainKeys})))
      const layer=layers[i]!
      const button=row.querySelector<HTMLButtonElement>('.detect-voice')!
      button.disabled=!!layer.gainKeys?.length || layer.mainId!==undefined
      button.onclick=async()=>{
        const ko=document.documentElement.lang==='ko'
        const before=this.editor.current()
        const current=()=>before===this.editor.current() && row.isConnected
        this.editor.pause()
        button.disabled=true
        this.editor.tell(ko?'본편 대화 분석 중…':'Detecting dialogue…')
        try {
          const duration=layer.duration ?? soundLengths.get(layer.file)!-(layer.offset??0)
          const gainKeys=await this.editor.detect({...layer,duration},current)
          if(!current()) return this.editor.tell(this.editor.text.timelineChanged!)
          if(!gainKeys.length) return this.editor.tell(ko?'대화를 찾지 못했습니다.':'No dialogue detected.')
          this.editor.change(this.layers.with(i,{...layer,gainKeys}))
          this.editor.tell(ko?'대화 구간을 25%로 낮췄습니다.':'Dialogue sections lowered to 25%.')
        } catch(error) {
          if(current()) this.editor.tell(error instanceof Error?error.message:this.editor.text.audioFailed!)
        } finally {
          if(this.layers[i]===layer) button.disabled=false
        }
      }
      row.disabled = !!layers[i]!.locked
      row.querySelector<HTMLInputElement>('[name=locked]')!.checked = row.disabled
      row.querySelector<HTMLInputElement>('[name=off]')!.checked = !!layers[i]!.off
      const { at, volume } = layers[i]!
      row.querySelector<HTMLInputElement>('[type=number]')!.value = String(at)
      row.querySelector<HTMLInputElement>('[type=range]')!.value = String(volume)
      row.querySelector('output')!.value = Math.round(volume * 100) + '%'
    })
  }

  private addRow(file: File, i: number): void {
    const row = this.template.content.firstElementChild!.cloneNode(true) as HTMLFieldSetElement
    row.querySelector('legend span')!.textContent = (i + 1) + ' · ' + file.name
    const at = row.querySelector<HTMLInputElement>('[type=number]')!
    const volume = row.querySelector<HTMLInputElement>('[type=range]')!
    const set = (change: Partial<Layer>, key?: string) => {
      this.editor.change(this.layers.map((one, index) => index === i ? { ...one, ...change } : one), key)
    }
    at.onchange = () => {
      if (at.value && at.validity.valid) set({ at: at.valueAsNumber })
      else at.value = String(this.layers[i]!.at)
    }
    volume.oninput = () => set({ volume: volume.valueAsNumber }, 'audio volume ' + i)
    for (const name of ['locked', 'off'] as const) {
      const input = row.querySelector<HTMLInputElement>('[name=' + name + ']')!
      input.onchange = () => set({ [name]: input.checked })
    }
    row.querySelector('button')!.onclick = () => this.editor.change(this.layers.filter((_, index) => index !== i))
    this.panel.append(row)
  }

  mute(muted: boolean): void {
    this.muted = muted
    this.gains.mute(muted)
    if (muted) this.pause()
  }

  /** Only a deliberate play or unmute gesture may open a route to the speakers. */
  start(): void {
    if (this.muted || !this.layers.length) return
    if (!this.players.length) {
      this.players = this.layers.map(layer => {
        const {file}=layer
        const player = new Audio(URL.createObjectURL(file))
        player.muted = true
        this.gains.tone(player,layer.eq)
        this.gains.set(player, trimmed(layer))
        return player
      })
    }
    const players = this.players
    this.gains.open(players).then(() => {
      if (this.players === players) this.ready = true
      else for (const player of players) this.gains.forget(player)
    }, () => this.failed())
  }

  follow(time: number): void {
    if (this.muted || !this.ready) return
    const solo = soloing(this.layers)
    this.players.forEach((player, i) => {
      const volume=trimmed(this.layers[i]!)
      const { at, offset: start = 0, duration = Infinity } = this.layers[i]!
      const offset = time - at + start
      if (this.layers[i]!.skipped || (solo && !this.layers[i]!.solo) || this.layers[i]!.off || !volume || time < at || time >= at + duration || offset >= player.duration) {
        player.muted = true
        return player.pause()
      }
      this.gains.set(player, volume * gainAt(this.layers[i]!.gainKeys,offset))
      if (Math.abs(player.currentTime - offset) > 0.1) player.currentTime = offset
      if (!player.paused) return
      player.muted = false
      player.play().catch(() => {
        if (this.players[i] === player && !player.muted) this.failed()
      })
    })
  }

  pause(): void {
    for (const player of this.players) {
      player.muted = true
      player.pause()
    }
  }

  private failed(): void {
    this.ready = false
    this.pause()
    this.editor.tell(this.editor.text.previewFailed!)
  }

  private clear(): void {
    this.pause()
    this.ready = false
    for (const player of this.players) {
      this.gains.forget(player)
      URL.revokeObjectURL(player.src)
      player.removeAttribute('src')
      player.load()
    }
    this.players = []
  }
}
