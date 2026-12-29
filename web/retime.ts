import { checkLevels, type Levels } from './dual.ts'
import { add, cutAt, type Edit } from 'seamcut-timeline'
import { wordsIn, type AllWords } from './words.ts'

const rates = { mix: 1, half: .5, fast: 1.5, double: 2, reverse: 1, hold1: 1, hold2: 1, hold5: 1 }

export interface Step {
  readonly levels?: Levels
  readonly mode: keyof typeof rates
  readonly from: number
  readonly to: number
}

export const held = ({ mode }: Step): number => mode.startsWith('hold') ? Number(mode.slice(4)) : 0
export const rateOf = ({ mode }: Step): number => rates[mode]

export function durationOf(step: Step): number {
  const { mode, from, to } = step
  if (typeof mode !== 'string' || !Object.hasOwn(rates, mode) || !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
    throw new RangeError('Invalid time edit')
  }
  if (mode === 'mix') checkLevels(step.levels)
  return held(step) || (to - from) / rateOf(step)
}

/** The new source starts at zero. Keep the original cues for other pieces that still use that file. */
export function substitute(edit: Edit, words: AllWords, index: number, source: number, step: Step) {
  const piece = edit[index]!
  const length = durationOf(step)
  const freeze = held(step)
  const cut = freeze ? cutAt(edit, index, step.from) : edit
  const at = index + Number(cut !== edit)
  const still = add(cut, source, length).at(-1)!
  const next = freeze ? cut.toSpliced(at, 0, still) : edit.with(index, { ...piece, source, from: 0, to: length })
  const last = words.reduce((id, word) => Math.max(id, word.id), 0)
  const own = wordsIn(words, { ...piece, from: step.from }).filter(word => !freeze || word.from <= step.from)
  const mapped = own.map((word, i) => {
    const begin = Math.max(step.from, word.from)
    const end = Math.min(step.to, word.to)
    const reverse = step.mode === 'reverse'
    const from = freeze ? 0 : (reverse ? step.to - end : begin - step.from) / rateOf(step)
    const to = freeze ? length : (reverse ? step.to - begin : end - step.from) / rateOf(step)
    return { ...word, source, id: last + i + 1, from, to }
  })
  return { edit: next, words: [...words, ...mapped], index: at }
}

export function reverseChannels(data: Float32Array, channels: number) {
  if (!Number.isSafeInteger(channels) || channels < 1 || data.length % channels !== 0) {
    throw new RangeError('Reversing audio requires a whole number of interleaved frames.')
  }
  const reversed = new Float32Array(data.length)
  for (let i = 0; i < data.length; i += channels) {
    for (let k = 0; k < channels; k++) reversed[data.length - channels - i + k] = data[i + k]!
  }
  return reversed
}
