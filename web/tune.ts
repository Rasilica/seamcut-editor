// What is done to the piece at the needle: how it comes in, how the video ends, and how loud the piece is.
import type { Change, Piece } from 'seamcut-timeline'

type Kind = Change['kind']

export interface TuneText {
  begins: { first: string; other: string }
  /** What the first piece can do, and what all others can. */
  changes: { first: { none: string; black: string }; other: Record<Kind | 'none', string> }
  seconds: (length: number) => string
  percent: (part: number) => string
}

export interface Shown {
  readonly piece: Piece
  readonly isFirst: boolean
  readonly isLast: boolean
  /** Whether pictures can be changed, and whether sound can. */
  readonly canDraw: boolean
  readonly canTune: boolean
  readonly detached: boolean
}

export interface OnTune {
  /** Changes with the same key are undone together. */
  alter(change: Pick<Piece, 'volume' | 'begin' | 'end'>, key?: string): void
}

const LENGTHS = [0.5, 1, 2]
const USUAL_LENGTH = 1

const element = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E
const select = (id: string): HTMLSelectElement => element<HTMLSelectElement>(id)

export class Tune {
  private readonly text: TuneText
  private readonly all = element<HTMLFieldSetElement>('effects')
  private readonly begin = select('begin')
  private readonly beginLength = select('begin-length')
  private readonly end = select('end')
  private readonly endLength = select('end-length')
  private readonly volume = element<HTMLInputElement>('volume')
  private readonly mute = element<HTMLButtonElement>('mute')
  private shown = ''

  constructor(text: TuneText, { alter }: OnTune) {
    this.text = text
    for (const lengths of [this.beginLength, this.endLength]) lengths.replaceChildren(...LENGTHS.map(length => new Option(text.seconds(length), String(length))))
    this.begin.onchange = this.beginLength.onchange = () => {
      const { value } = this.begin
      alter({ begin: value === 'none' ? undefined : { kind: value as Kind, length: Number(this.beginLength.value) } })
    }
    this.end.onchange = this.endLength.onchange = () => alter({ end: this.end.value === 'none' ? undefined : Number(this.endLength.value) })
    this.volume.oninput = () => alter({ volume: this.volume.valueAsNumber }, 'volume')
    this.mute.onclick = () => alter({ volume: this.volume.valueAsNumber ? 0 : 1 })
  }

  show(next: Shown): void {
    // Replacing a list while it is open would close it.
    const key = JSON.stringify(next)
    if (key === this.shown) return
    this.shown = key
    const { piece, isFirst, isLast, canDraw, canTune } = next
    const { begin, end, volume = 1 } = piece
    const { begins, changes, percent } = this.text
    this.all.disabled = piece.isRemoved
    element('begin-label').textContent = isFirst ? begins.first : begins.other
    const kinds = Object.entries(isFirst ? changes.first : changes.other)
    this.begin.replaceChildren(...kinds.map(([kind, name]) => {
      const can = kind === 'none' || (kind === 'sound' ? canTune : canDraw)
      return Object.assign(new Option(name, kind), { disabled: !can })
    }))
    this.begin.value = begin && kinds.some(([kind]) => kind === begin.kind) ? begin.kind : 'none'
    this.beginLength.value = String(begin?.length ?? USUAL_LENGTH)
    this.beginLength.hidden = this.begin.value === 'none'
    element('ending').hidden = !isLast
    this.end.value = end ? 'black' : 'none'
    this.end.options[1]!.disabled = !canDraw
    this.endLength.value = String(end ?? USUAL_LENGTH)
    this.endLength.hidden = !end
    this.volume.disabled = this.mute.disabled = !canTune || next.detached
    this.volume.value = String(volume)
    this.volume.setAttribute('aria-valuetext', percent(volume))
    element('loudness').textContent = percent(volume)
    this.mute.setAttribute('aria-pressed', String(volume === 0))
  }
}
