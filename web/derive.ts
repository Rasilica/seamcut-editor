import type { Chosen } from './files.ts'
import { save } from './save.ts'
import { durationOf, type Step } from './retime.ts'

/** Keep just the recipe in a project. The worker makes media that both players and the cutter can use. */
export async function derive(input: Chosen, step: Step, progress = (_done: number) => {}, signal?: AbortSignal): Promise<Chosen> {
  durationOf(step)
  signal?.throwIfAborted()
  const steps = [...(input.origin?.steps ?? []), step]
  if (steps.length > 32) throw new RangeError('Too many successive transformations')
  const task = save({ file: input.file, step }, progress)
  signal?.addEventListener('abort', task.stop, { once: true })
  const result = await task.done.finally(() => signal?.removeEventListener('abort', task.stop))
  if (!result?.file) throw new DOMException('Stopped', 'AbortError')
  const original = input.origin?.file ?? input.file
  const name = original.name.replace(/\.[^.]+$/, '') + ' (' + step.mode + ').mp4'
  const file = new File([result.file], name, { type: 'video/mp4' })
  return { file, handle: input.handle, origin: { file: original, steps } }
}
