// Titles and subtitles. They belong to a time of one of the videos, so they stay with what is seen there
// however its pieces are cut and moved.
import { onScreenAt, seenAt, type Caption, type Subtitle, pictureLevel } from 'seamcut/editor'
import { goesOn, placeAt, startOf, type Edit, type Part, type Plan, type Side } from 'seamcut-timeline'

export interface Words extends Caption {
  readonly id: number
  /** The number of the video. */
  readonly source: number
  /** The number of the subtitle file that they come from, if they do. */
  readonly file?: number | undefined
  /** Whether players can show and hide them, as they are not drawn into the pictures. */
  readonly isTrack?: boolean | undefined
}

export type AllWords = readonly Words[]

/** Pieces that a video goes on over, with the time at which they begin on the strip. */
interface Run {
  readonly source: number
  readonly from: number
  readonly to: number
  readonly at: number
}

/** Where words are on the strip. */
export interface Bar {
  /** Stays the same wherever the words go. They have several bars if something between was taken out. */
  readonly key: string
  readonly words: Words
  readonly run: Run
  readonly at: number
  readonly length: number
  /** Counted from the top. Words that are there at the same time are in different rows. */
  readonly row: number
}

const LEAST_LENGTH = 0.1
const SAME = 0.0005

const nextOf = (numbers: readonly number[]): number => numbers.reduce((most, one) => Math.max(most, one), 0) + 1

/** Puts a title over a video. */
export const write = (all: AllWords, words: Omit<Words, 'id'>): AllWords => [...all, { ...words, id: nextOf(all.map(({ id }) => id)) }]

/** Puts everything from a subtitle file over a video. */
export function writeFile(all: AllWords, source: number, subtitles: readonly Caption[], isTrack: boolean): AllWords {
  const [first, file] = [nextOf(all.map(({ id }) => id)), nextOf(all.map(({ file }) => file ?? 0))]
  return [...all, ...subtitles.map((one, i): Words => ({ ...one, id: first + i, source, file, isTrack }))]
}

export const reword = (all: AllWords, id: number, change: Partial<Pick<Words, 'text' | 'from' | 'to' | 'source'>>): AllWords =>
  all.map(one => (one.id === id ? { ...one, ...change } : one))

/** The words themselves, and all others from the same subtitle file. */
const alikeIn = (all: AllWords, id: number): ((words: Words) => boolean) => {
  const file = all.find(one => one.id === id)?.file
  return one => one.id === id || (file !== undefined && one.file === file)
}

export type Style = Omit<Caption, keyof Subtitle> & Pick<Words, 'isTrack'>

export function restyle(all: AllWords, id: number, change: Style): AllWords {
  const isAlike = alikeIn(all, id)
  return all.map(one => (isAlike(one) ? { ...one, ...change } : one))
}

export const erase = (all: AllWords, id: number): AllWords => all.filter(one => one.id !== id)

export function eraseFile(all: AllWords, id: number): AllWords {
  const isAlike = alikeIn(all, id)
  return all.filter(one => !isAlike(one))
}

// Keep the original drawing order, even after cues are moved or multiple transcripts overlap.
const BLOCK = 32
const bounds = new WeakMap<AllWords, readonly { from: number; to: number }[]>()

function matching(all: AllWords, from: number, to: number, accept: (word: Words) => boolean): Words[] {
  if (all.length <= BLOCK) return all.filter(accept)
  let ranges = bounds.get(all)
  if (!ranges) {
    ranges = Array.from({ length: Math.ceil(all.length / BLOCK) }, (_, i) => {
      const group = all.slice(i * BLOCK, (i + 1) * BLOCK)
      return { from: Math.min(...group.map(w => w.from)), to: Math.max(...group.map(w => w.to)) }
    })
    bounds.set(all, ranges)
  }
  const found: Words[] = []
  for (const [i, range] of ranges.entries()) {
    if (range.to <= from || range.from - SAME > to) continue
    const end = Math.min(all.length, (i + 1) * BLOCK)
    for (let j = i * BLOCK; j < end; j++) if (accept(all[j]!)) found.push(all[j]!)
  }
  return found
}

/** What is seen over a picture that begins at `time`. */
export const wordsAt = (all: AllWords, source: number, time: number): Words[] =>
  seenAt(matching(all, time, time, one => one.source === source), time)

/** What is there at any time of a stretch of a video. */
export const wordsIn = (all: AllWords, { source, from, to }: Pick<Part, 'source' | 'from' | 'to'>): Words[] =>
  matching(all, from, to, one => one.source === source && one.from < to - SAME && one.to > from + SAME)

/** What is seen at a time of the new video, and how much there is of it. While pieces blend, there are two. */
export const layersAt = (plan: Plan, all: AllWords, time: number): { captions: Words[]; level: number }[] => onScreenAt(plan, time, SAME)
  .map(part => ({ captions: wordsAt(all, part.source, time - part.at + part.from), level: pictureLevel(part, time - part.at) }))

function runsOf(edit: Edit): Run[] {
  const runs: Run[] = []
  for (let i = 0; i < edit.length; i++) {
    const { source, from, isRemoved } = edit[i]!
    if (isRemoved) continue
    const at = startOf(edit, i)
    while (!edit[i + 1]?.isRemoved && goesOn(edit[i], edit[i + 1])) i++
    runs.push({ source, from, to: edit[i]!.to, at })
  }
  return runs
}

/** The words over all pieces that are not taken out, in the order in which they come. */
export function barsOf(edit: Edit, all: AllWords): Bar[] {
  if (!all.length) return []
  const counts = new Map<Words, number>()
  const found = runsOf(edit).flatMap(run => wordsIn(all, run).map(words => {
    const from = Math.max(words.from, run.from)
    const count = counts.get(words) ?? 0
    counts.set(words, count + 1)
    const key = `${words.id} ${count}`
    return { key, words, run, at: run.at + from - run.from, length: Math.min(words.to, run.to) - from }
  }))
  const ends: number[] = []
  return found.sort((a, b) => a.at - b.at).map(bar => {
    const free = ends.findIndex(end => end <= bar.at + SAME)
    const row = free < 0 ? ends.length : free
    ends[row] = bar.at + bar.length
    return { ...bar, row }
  })
}

/** Lets words begin at another time on the strip, which can be over another video. */
export function moveWords(edit: Edit, all: AllWords, { words: { id, from, to }, run }: Bar, at: number): AllWords {
  const { index, time } = placeAt(edit, Math.max(0, at))
  const piece = edit[index]
  // What is not seen of their beginning stays before what is seen.
  const begin = time - Math.max(0, run.from - from)
  return piece && !piece.isRemoved ? reword(all, id, { source: piece.source, from: begin, to: begin + to - from }) : all
}

/** Moves an end of words to a time on the strip, as far as the video goes on there. */
export function stretchWords(all: AllWords, { words, run }: Bar, side: Side, at: number): AllWords {
  const time = Math.max(run.from, Math.min(run.to, at - run.at + run.from))
  const change = side === 'from' ? { from: Math.min(time, words.to - LEAST_LENGTH) } : { to: Math.max(time, words.from + LEAST_LENGTH) }
  return reword(all, words.id, change)
}

/** The parts to save with what is to be read over them. */
export const withWords = (parts: readonly Part[], all: AllWords): Part[] => parts.map(part => {
  const own = wordsIn(all, part).filter(({ text }) => text.trim())
  return {
    ...part,
    captions: own.filter(({ isTrack }) => !isTrack).map(({ id, source, file, isTrack, ...caption }): Caption => caption),
    subtitles: own.filter(({ isTrack }) => isTrack).map(({ from, to, text }): Subtitle => ({ from, to, text })),
  }
})
