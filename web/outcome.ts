// Finds out what the new video will be like, and what this browser can do to it.
import { targetOf, fitOf, fixedSoundOf } from 'seamcut/editor'
import { CannotCut, canEncode, type Cuttable } from 'seamcut'
import type { Video } from './video.ts'

export interface Outcome {
  readonly target: Cuttable | null
  /** Videos that are encoded again as a whole, as they are of another kind. */
  readonly converted: readonly Video[]
  /** If not, videos of the target's kind can only be cut where a complete picture is. */
  readonly isFree: boolean
  /** Whether pictures can blend and fade, and words be drawn into them. */
  readonly canDraw: boolean
  /** The kind of sound that cannot be changed, if there is one. */
  readonly fixedSound: string | null
  /** Why these pieces cannot be saved. */
  readonly problem?: unknown
}

export const UNKNOWN: Outcome = { target: null, converted: [], isFree: true, canDraw: true, fixedSound: null }

export async function whileCurrent<T>(request: Promise<T>, current: () => boolean): Promise<T | undefined> {
  try {
    const result = await request
    return current() ? result : undefined
  } catch (error) {
    if (current()) throw error
    return undefined
  }
}

export async function foresee(videos: readonly Video[], clips: Parameters<typeof targetOf>[0]): Promise<Outcome> {
  const used = videos.filter(({ source }) => clips.some(clip => clip.source === source))
  const canDraw = await targetOf(clips.map(clip => ({ ...clip, fadeIn: 1 }))).then(() => true, (error: unknown) => {
    if (error instanceof CannotCut) return false
    throw error
  })
  const shared = { ...UNKNOWN, canDraw, fixedSound: await fixedSoundOf(used.map(({ source }) => source)) }
  try {
    const target = await targetOf(clips)
    if (!target) return shared
    const fits = await Promise.all(used.map(({ source }) => fitOf(source, target)))
    return { ...shared, target, converted: used.filter((_, i) => fits[i] === 'converted'), isFree: await canEncode(target) }
  } catch (problem) {
    return { ...shared, problem }
  }
}
