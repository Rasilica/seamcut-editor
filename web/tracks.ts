import { measureAudio, type Layer } from './background.ts'
import { clock, lengthOf, type Edit, type Plan, type Side } from 'seamcut-timeline'
import { source, type Inset } from 'seamcut-compose'
import { Lane } from './lane.ts'
import { adjustTime, lengths, sourceTime, span } from './timing.ts'

interface Media {
  readonly insets: readonly Inset[]
  readonly background: readonly Layer[]
}

interface Project extends Media {
  readonly edit: Edit
  readonly view: { readonly speed: number }
}

interface Editor {
  time(): number
  pause(): void
  seek(time: number): void
  change(next: Media): void
  text: Record<string, string>
}

interface Bar {
  readonly locked: boolean
  readonly key: string
  readonly kind: keyof Media
  readonly index: number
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
    if (span(layer, lengths.get(layer.file)!) <= 0) return layer.file.name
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
  private readonly ruler = document.getElementById('track-ruler')!
  private readonly editor: Editor
  private readonly lane: Lane<Bar>
  private media: Media = { insets: [], background: [] }
  private pending: Media | null = null
  private end = 0
  private scale = 1
  private seek = (_time: number) => {}

  constructor(editor: Editor) {
    this.editor = editor
    this.lane = new Lane<Bar>(this.place, {
      needle: editor.time,
      info: bar => bar,
      labelOf: bar => bar.text,
      choose: (_, time) => this.seek(time),
      write: bar => this.seek(bar.at),
      pull: (bar, side, time) => {
        editor.pause()
        this.pending = this.update(bar, side, time)
        this.paint(this.pending)
      },
      letGo: done => {
        const next = this.pending
        this.pending = null
        if (done && next) editor.change(next)
        else this.paint(this.media)
      },
      nudge: (bar, by, far) => editor.change(this.update(bar, null, bar.at + by * (far ? 1 : .1))),
      erase: ({ kind, index }) => editor.change({ ...this.media, [kind]: this.media[kind].toSpliced(index, 1) }),
    })
  }

  show({ edit, view, insets, background }: Project, plan: Plan, scale: number): void {
    const last = plan.at(-1)
    this.end = last ? (last.at + last.to - last.from) / view.speed : 0
    if (insets !== this.media.insets || background !== this.media.background) this.pending = null
    this.media = { insets, background }
    this.panel.hidden = !this.end || !(insets.length || background.length)
    document.getElementById('track-help')!.hidden = this.panel.hidden
    if (this.panel.hidden) return this.lane.show([])
    const width = lengthOf(edit) * scale
    this.panel.style.inlineSize = width + 'px'
    this.scale = width / this.end
    this.seek = time => {
      this.editor.pause()
      this.editor.seek(sourceTime(edit, plan, time * view.speed))
    }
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
    if (!this.panel.hidden) this.place.style.setProperty('--needle', this.editor.time() * this.scale + 'px')
  }

  private paint(media: Media): void {
    const bars: Bar[] = []
    for (const kind of ['insets', 'background'] as const) {
      const audio = kind === 'background'
      const label = this.editor.text[audio ? 'audioTrack' : 'pictureTrack']
      for (const [index, layer] of media[kind].entries()) {
        const { at, file } = layer
        const length = Math.min(span(layer, lengths.get(file)!), this.end - at)
        if (!(length > 0)) continue
        bars.push({
          locked: !!layer.locked, kind, index, at, length, row: bars.length, key: kind + '-' + index, id: audio ? -1 - index : index,
          text: label + ' ' + (index + 1) + ' · ' + clock(at, 2) + ' – ' + clock(at + length, 2) + ' · ' + file.name,
        })
      }
    }
    this.lane.show(bars, this.scale)
  }

  private update({ kind, index }: Bar, side: Side | null, time: number): Media {
    const layers = this.media[kind]
    const layer = layers[index]!
    const timing = adjustTime(layer, lengths.get(layer.file)!, side, time, this.end)
    return { ...this.media, [kind]: layers.map((one, i) => i === index ? { ...one, ...timing } : one) }
  }
}
