import {bindMain, type MainEditor} from './main-drag.ts'
import {curve} from "./gain-curve.ts"
import {marquee} from './marquee.ts'
import {alignStart, all, pick, grouped, shift, paste, transfer, splitVideo} from './selection.ts'
import { drawPeaks } from './peaks.ts'
import { soundLengths, measureAudio, type Layer } from './background.ts'
import { clock, lengthOf, type Edit, type Plan, type Side } from 'seamcut-timeline'
import { source, type Inset } from 'seamcut-compose'
import { height, resizeRows } from './rack.ts'
import { placeClip, rowIds, moveRow, type Picture } from './mix.ts'
import { Lane } from './lane.ts'
import { adjustTime, lengths, outputRow, sourceTime, span } from './timing.ts'

interface Media {
  readonly insets: readonly Picture[]
  readonly background: readonly Layer[]
}

interface Project extends Media {
  readonly edit: Edit
  readonly view: { readonly speed: number }
}

interface Editor extends MainEditor {
  time(): number
  pause(): void
  seek(time: number): void
  tell(message:string):void
  change(next: Media): void
  text: Record<string, string>
}

interface Bar {
  readonly locked: boolean
  readonly key: string
  readonly kind: keyof Media
  readonly index: number
  readonly lane: string
  readonly row: number
  readonly at: number
  readonly length: number
  readonly id: number
  readonly text: string
}

/** Return the first source with no recording left after its trim, before replacing the active edit. */
export async function measureTracks({ layers, insets }: { layers: readonly Layer[]; insets: readonly Inset[] }) {
  for (const layer of layers) {
    await measureAudio(layer.file)
    if (span(layer, soundLengths.get(layer.file)!) <= 0) return layer.file.name
  }
  for (const layer of insets) {
    const item = await source(layer.file)
    await item.close()
    if (span(layer, item.length) <= 0) return layer.file.name
    lengths.set(layer.file, item.length)
  }
}

export class Tracks {
  private readonly panel = document.getElementById('output-tracks')!
  private readonly place = document.getElementById('tracks')!
  private readonly main = document.getElementById('output-main')!
  private readonly ruler = document.getElementById('track-ruler')!
  private readonly editor: Editor
  private readonly lane: Lane<Bar>
  private media: Media = { insets: [], background: [] }
  private targets: {top:number;bottom:number;index:number}[] | undefined
  private moved:Media | null=null
  private pending: Media | null = null
  private edges:number[]=[]
  private seams:number[]=[]
  private end = 0
  private scale = 1
  private seek = (_time: number) => {}

  private selected = new Set<string>()
  private clipboard: Media | null = null
  private readonly menu=document.createElement('div')
  private readonly count=document.createElement('span')
  private readonly ko=document.documentElement.lang==='ko'

  reset(){
    this.selected.clear()
    this.clipboard=null
    this.mark()
  }

  private clip(key:string){
    const [kind,index]=key.split('-')
    return this.media[kind as keyof Media][Number(index)]
  }

  private part(key?:string){
    const keys=key && !this.selected.has(key)?[key]:[...this.selected]
    return pick(this.media,keys.flatMap(k=>this.clip(k)??[]))
  }

  private select(part:Media,media=this.media){
    const clips=new Set(all(part))
    this.selected.clear()
    for(const kind of ['insets','background'] as const){
      media[kind].forEach((c,i)=>{if(clips.has(c)) this.selected.add(kind+'-'+i)})
    }
    this.mark()
  }

  private mark(){
    for(const el of this.place.querySelectorAll<HTMLElement>('[data-key]')){
      const key=el.dataset['key']!
      el.setAttribute('aria-pressed',String(this.selected.has(key)))
      el.classList.toggle('grouped',!!this.clip(key)?.group)
    }
    const n=this.selected.size
    this.menu.hidden=!n && !this.clipboard
    this.count.textContent=this.ko?n+'개 선택':n+' selected'
    const part=this.part()
    const [video]=part.insets
    for(const b of this.menu.querySelectorAll('button')){
      b.disabled=b.value==='split' ? part.insets.length!==1 :
        b.value==='lift' ? part.insets.length!==1 || !video?.row || this.media.insets.filter(c=>c.row===video.row).length<2 :
        b.value==='v'?!this.clipboard:b.value==='g'?n<2:b.value==='u'?!all(part).some(c=>c.group):!n
    }
  }

  private action(key:string){
    const part=this.part()
    if(key==='align'){
      this.editor.pause()
      const next=alignStart(this.media,part,this.editor.time(),this.end)
      if(next===this.media) return this.blocked()
      this.move(next)
      return
    }
    if(key==='split'){
      this.editor.pause()
      const time=this.editor.time()
      const video=part.insets[0]
      const result=splitVideo(this.media,part,time)
      if(!video || !result || time>=this.end || time>=video.at+span(video,lengths.get(video.file)!))
        return this.editor.tell(this.ko?'잠금이 풀린 영상 레이어 하나를 선택하고 재생선을 조각 안에 놓으세요. 영상과 음성은 각각 최대 128개입니다.':'Select one unlocked video layer and position the playhead inside it. Check the 128-clip limit.')
      this.commitTransfer(result.media,result.part)
      return
    }
    if(key==='lift'){
      const rows=this.media.insets
      const video=part.insets[0]
      if(!video || part.insets.length!==1 || !video.row || part.background.some(a=>a.locked)) return this.blocked()
      const insets=placeClip(rows,rows.indexOf(video),-1)
      if(insets===rows) return this.blocked()
      const next={...this.media,insets}
      this.commitTransfer(next,pick(next,[insets[rows.findLastIndex(c=>c.row===video.row)]!]))
      return
    }
    if(key==='c'){
      if(this.selected.size) this.clipboard=part
      this.mark()
      return
    }
    if(key==='up'||key==='down'){
      const result=transfer(this.media,part,key==='up'?-1:1,0,this.end)
      if(!result) return this.blocked()
      this.commitTransfer(result.media,result.part)
      return
    }
    const source=key==='d'?part:this.clipboard
    if((key==='v'||key==='d') && source){
      const time=key==='d'?Math.min(...all(part).map(c=>c.at)):this.editor.time()
      const next=paste(this.media,source,time,this.end)
      if(next===this.media) return this.editor.tell(this.ko?'붙여넣을 시간이나 트랙 공간이 부족합니다.':'Not enough time or track capacity to paste.')
      const added={insets:next.insets.slice(this.media.insets.length),background:next.background.slice(this.media.background.length)}
      this.editor.change(next)
      this.select(added,next)
      this.place.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({preventScroll:true})
    }else if(key==='g'||key==='u'){
      if(!this.selected.size || (key==='g' && this.selected.size<2)) return
      const next=grouped(this.media,part,key==='g')
      if(next===this.media) return this.editor.tell(this.ko?'잠긴 클립이 있습니다.':'Selection contains a locked clip.')
      const keys=new Set(this.selected)
      this.editor.change(next)
      this.selected=keys
      this.mark()
    }
  }

  private blocked(){
    this.editor.tell(this.ko?'잠금, 클립 겹침 또는 트랙 범위를 확인하세요.':'Check for locks, overlaps or missing destination tracks.')
  }

  private commitTransfer(next:Media,part:Media){
    this.editor.change(next)
    this.select(part,next)
    queueMicrotask(()=>this.place.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({preventScroll:true}))
  }

  private move(next:Media){
    const keys=new Set(this.selected)
    this.editor.change(next)
    if(keys.size>1) {this.selected=keys;this.mark()}
  }

  private toggle(key:string){
    const unit=all(pick(this.media,[this.clip(key)!]))
    const current=all(this.part())
    this.select(pick(this.media,this.selected.has(key)?current.filter(c=>!unit.includes(c)):[...current,...unit]))
  }

  private setup(){
    this.menu.id='clip-actions'
    this.count.setAttribute('aria-live','polite')
    this.menu.append(this.count)
    for(const [key,label,en] of [['align','시작을 재생선에 맞춤','Align start to playhead'],['split','영상 분할','Split video'],['lift','새 영상 트랙으로','Move to new video track'],['c','복사','Copy'],['v','붙여넣기','Paste'],['d','복제','Duplicate'],['up','위 트랙으로','Move up'],['down','아래 트랙으로','Move down'],['g','그룹화','Group'],['u','그룹 해제','Ungroup']] as const){
      const button=document.createElement('button')
      button.type='button'
      button.value=key
      button.textContent=this.ko?label:en
      button.title=key.length>1?button.textContent:'Ctrl / ⌘ + '+(key==='u'?'Shift + G':key.toUpperCase())
      button.onclick=()=>this.action(key)
      this.menu.append(button)
    }
    document.getElementById('track-tools')!.prepend(this.menu)
    this.mark()
    marquee(this.place,(keys,add)=>{
      const clips=keys.flatMap(key=>this.clip(key)??[])
      this.select(pick(this.media,add?[...all(this.part()),...clips]:clips))
      this.place.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({preventScroll:true})
    })
    this.place.addEventListener('pointerdown',event=>{
      const key=(event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset['key']
      if(event.button!==0 || !key) return
      if(event.shiftKey || event.ctrlKey || event.metaKey){
        this.toggle(key)
        this.place.querySelector<HTMLElement>('[data-key="'+key+'"]')?.focus({preventScroll:true})
        event.stopImmediatePropagation()
        event.preventDefault()
      }else if(!this.selected.has(key)) this.select(this.part(key))
    },true)
    document.getElementById('strip')!.addEventListener('keydown',event=>{
      if(!event.isComposing && !event.altKey && !event.shiftKey && (event.ctrlKey||event.metaKey) &&
        event.key.toLowerCase()==='v' && this.clipboard && !(event.target as Element).closest('textarea,input:not(#position),[contenteditable]')){
        event.preventDefault()
        if(!event.repeat) this.action('v')
      }
    })
    this.place.addEventListener('keydown',event=>{
      if(event.isComposing || event.altKey) return
      const key=event.key.toLowerCase()
      if(!event.ctrlKey && !event.metaKey && !event.shiftKey && key===document.querySelector<HTMLSelectElement>('#split-key')!.value &&
        (event.target as Element).closest('[data-key^="insets-"]')){
        event.preventDefault()
        event.stopPropagation()
        const id=(event.target as HTMLElement).closest<HTMLElement>('[data-key]')!.dataset['key']!
        if(!event.repeat){
          if(!this.selected.has(id)) this.select(this.part(id))
          this.action('split')
        }
        return
      }
      if(key==='enter' && event.shiftKey){
        const id=(event.target as HTMLElement).dataset['key']
        if(!id) return
        event.preventDefault()
        event.stopImmediatePropagation()
        if(!event.repeat) this.toggle(id)
        return
      }
      if(key==='escape') {this.selected.clear();this.mark();return}
      if(!(event.ctrlKey||event.metaKey) || !['c','v','g','d'].includes(key)) return
      if(key==='d' && (!this.selected.size || event.shiftKey)) return
      if(key==='v'&&!this.clipboard) return
      event.preventDefault()
      event.stopPropagation()
      if(!event.repeat) this.action(key==='g'&&event.shiftKey?'u':key)
    })
  }

  constructor(editor: Editor) {
    this.editor = editor
    this.setup()
    this.lane = new Lane<Bar>(this.place, {
      needle: editor.time,
      guides:()=>this.seams,
      info: bar => bar,
      labelOf: bar => bar.text,
      choose: (bar, time) => {this.select(pick(this.media,[this.clip(bar.key)!]));this.seek(time)},
      write: bar => this.seek(bar.at),
      pull: (bar, side, time, y) => {
        editor.pause()
        this.pending = !side && time === bar.at ? this.media : this.update(bar, side, time)
        const part=this.part(bar.key)
        this.moved=null
        if (!side) {
          this.targets ??= [...this.place.querySelectorAll<HTMLElement>('[data-key^="'+bar.kind+'-"]')].map(el=>{
            const {top,bottom}=el.getBoundingClientRect()
            return {top,bottom,index:Number(el.dataset['key']!.split('-')[1])}
          })
          const to=this.targets.find(r=>y>=r.top && y<r.bottom)?.index
          const rows: readonly (Picture | Layer)[]=this.pending[bar.kind]
          const ids=rowIds(this.media[bar.kind])
          if(to!==undefined && ids[to]!==ids[bar.index]){
            if(all(part).length>1){
              const down=(ids[to]!-ids[bar.index]!)*(bar.kind==='insets'?-1:1)
              const result=transfer(this.media,part,down,Math.round((time-bar.at)*100)/100,this.end,bar.kind)
              this.moved=result?.part??null
              this.pending=result?.media??null
              this.paint(this.pending??this.media)
              return
            }
            const placed=placeClip(rows,bar.index,to)
            const reorder=placed===rows && !rows[to]?.row && !rows[bar.index]?.row
            this.pending={...this.pending,[bar.kind]:reorder ? moveRow(rows,bar.index,to) : placed}
          }
        }
        this.paint(this.pending)
      },
      letGo: done => {
        this.targets=undefined
        const next = this.pending
        this.pending = null
        const moved=this.moved
        this.moved=null
        if(done && next && moved) this.commitTransfer(next,moved)
        else if(done && next) this.move(next)
        else if(done && !next) this.blocked()
        else this.paint(this.media)
      },
      nudge: (bar, by, far) => this.move(this.update(bar, null, bar.at + by * (far ? 1 : .1))),
      erase: bar => {
        const part=this.part(bar.key)
        if(all(part).some(c=>c.locked)) return
        editor.change({insets:this.media.insets.filter(c=>!part.insets.includes(c)),
          background:this.media.background.filter(c=>!part.background.includes(c))})
      },
    })
  }

  show({ edit, view, insets, background }: Project, plan: Plan, scale: number): void {
    const last = plan.at(-1)

    this.end = last ? (last.at + last.to - last.from) / view.speed : 0
    if (insets !== this.media.insets || background !== this.media.background) this.pending = null
    const changed=insets!==this.media.insets || background!==this.media.background
    const previous=changed?all(this.part()):[]
    this.media = { insets, background }
    if(previous.length){
      const current=new Set(all(this.media))
      this.select(pick(this.media,previous.filter(c=>current.has(c))))
    }
    this.panel.hidden = !this.end
    document.getElementById('track-help')!.hidden = this.panel.hidden
    if (this.panel.hidden) return this.lane.show([])
    const width = lengthOf(edit) * scale
    this.panel.style.inlineSize = width + 'px'
    this.scale = width / this.end
    this.seek = time => {
      this.editor.pause()
      this.editor.seek(sourceTime(edit, plan, time * view.speed))
    }
    const row = outputRow(edit, plan, view.speed)
    this.seams = [...new Set([...row.map(c => c.at), ...plan.map(p => (p.at + p.to - p.from) / view.speed)])]
    this.main.replaceChildren(...row.map(clip => {
      const {index, at, end} = clip
      const button = document.createElement('button')
      button.type = 'button'
      button.style.left = at / this.end * 100 + '%'
      button.style.width = (end - at) / this.end * 100 + '%'
      button.textContent = 'V1 · ' + (this.ko ? '본편 ' : 'Main ') + (index + 1) + ' · ' + clock(at, 2) + ' – ' + clock(end, 2)
      button.title = button.textContent
      bindMain(button, this.editor, row, clip, edit, view.speed, this.scale, () =>
        document.querySelector<HTMLInputElement>('#snap')!.checked ? [this.editor.time(), ...this.edges] : [])
      button.onclick = event => {
        const time = (event.clientX - this.main.getBoundingClientRect().left) / this.scale
        this.seek(event.detail ? Math.max(at, Math.min(time, end)) : at)
      }
      return button
    }))
    const ticks = width < 420 ? 2 : 4
    this.ruler.replaceChildren(...Array.from({ length: ticks + 1 }, (_, i) => {
      const tick = document.createElement('span')
      tick.textContent = clock(this.end * i / ticks, 2)
      return tick
    }))
    this.paint(this.pending ?? this.media)
    this.follow()
  }

  follow(): void {
    if (!this.panel.hidden) this.panel.style.setProperty('--needle', this.editor.time() * this.scale + 'px')
  }

  private paint(media: Media): void {
    const bars: Bar[] = []
    const lanes=new Map<string,number>()
    for (const kind of ['insets', 'background'] as const) {
      const audio = kind === 'background'
      const label = this.editor.text[audio ? 'audioTrack' : 'pictureTrack']
      const ids=rowIds(media[kind])
      const entries=[...media[kind].entries()]
      if (!audio) entries.reverse()
      for (const [index, layer] of entries) {
        if ('skipped' in layer && layer.skipped) continue
        const { at, file } = layer
        const length = Math.min(span(layer, (audio ? soundLengths : lengths).get(file)!), this.end - at)
        if (!(length > 0)) continue
        const lane=kind+'-'+ids[index]
        if(!lanes.has(lane)) lanes.set(lane,lanes.size)
        bars.push({
          locked: !!layer.locked, kind, index, at, length, lane, row: lanes.get(lane)!, key: kind + '-' + index, id: audio ? -1 - index : index,
          text: (audio?'A':'V')+(ids[index]!+2)+' · '+label + ' ' + (index + 1) + ' · ' + clock(at, 2) + ' – ' + clock(at + length, 2) + ' · ' + file.name,
        })
      }
    }
    this.edges=bars.flatMap(b=>[b.at,b.at+b.length])
    this.lane.show(bars, this.scale)
    for(const [i,bar] of bars.entries()){
      const el=this.place.children[i] as HTMLElement
      el.dataset['lane']=bar.lane
      if(bar.kind==='background'){
        const audio=media.background[bar.index]!
        curve(el,audio,bar.length,gainKeys=>{
          if(media===this.media && !audio.locked)
            this.editor.change({...media,background:media.background.with(bar.index,{...audio,gainKeys})})
        })
        drawPeaks(el,audio,bar.length,soundLengths.get(audio.file)!)
      }
      el.dataset['height']=String(height(bar.lane))
    }
    resizeRows()
    this.mark()
    if(this.moved){
      const moved=new Set(all(this.moved))
      for(const bar of bars) this.place.querySelector('[data-key="'+bar.key+'"]')!.setAttribute('aria-pressed',String(moved.has(media[bar.kind][bar.index]!)))
    }
  }

  private update({ kind, index }: Bar, side: Side | null, time: number): Media {
    const layers = this.media[kind]
    const layer = layers[index]!
    const part=this.part(kind+'-'+index)
    if(side && all(part).length>1){
      const size=(a:Picture|Layer)=> (this.media.background.includes(a as Layer)?soundLengths:lengths).get(a.file)!
      const edge=(a:Picture|Layer)=>side==='from'?a.at:Math.min(this.end,a.at+span(a,size(a)))
      const delta=time-edge(layer)
      const changes=new Map<Picture|Layer,ReturnType<typeof adjustTime>>()
      for(const clip of all(part)){
        const patch=adjustTime(clip,size(clip),side,edge(clip)+delta,this.end)
        if(clip.locked || !Number.isFinite(patch.duration) || Math.abs((side==='from'?patch.at:patch.at+patch.duration)-edge(clip)-delta)>.011) return this.media
        changes.set(clip,patch)
      }
      const update=<T extends Layer|Picture>(a:T)=>changes.has(a)?{...a,...changes.get(a)}:a
      return {insets:this.media.insets.map(update),background:this.media.background.map(update)}
    }
    if(!side && all(part).length>1) return shift(this.media,part,Math.round((time-layer.at)*100)/100,this.end)
    const timing = adjustTime(layer, (kind === 'background' ? soundLengths : lengths).get(layer.file)!, side, time, this.end)
    return { ...this.media, [kind]: layers.map((one, i) => i === index ? { ...one, ...timing } : one) }
  }
}
