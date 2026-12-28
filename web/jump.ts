import { clock, finishedTime, lengthOf, type Edit, type Plan } from 'seamcut-timeline'
import { sourceTime } from './timing.ts'

export function parseTime(value: string): number | null {
  const parts = value.trim().replace(',', '.').split(':')
  const last = parts.pop()!
  if (parts.length > 2 || !/^\d+(?:\.\d{1,3})?$/.test(last)) return null
  if (parts.length && (Number(last) >= 60 || !/^\d+$/.test(parts[0]!))) return null
  if (parts.length === 2 && !/^[0-5]?\d$/.test(parts[1]!)) return null
  const seconds = [...parts, last].reduce((total, part) => total * 60 + Number(part), 0)
  return Number.isFinite(seconds) ? seconds : null
}

function outputEnd(plan: Plan): number {
  const last = plan.at(-1)
  return last ? last.at + last.to - last.from : 0
}

const millis = (seconds: number) => Math.round(seconds * 1000) / 1000

export function timelinePosition(edit: Edit, plan: Plan, seconds: number, speed: number): number | null {
  const end = outputEnd(plan)
  if (!end || !Number.isFinite(seconds) || seconds < 0 || seconds > Math.max(end / speed, millis(end / speed))) return null
  // The exact end could point into an excluded tail. Seek inside the last kept frame.
  return sourceTime(edit, plan, Math.min(seconds * speed, Math.max(0, end - .001)))
}

interface Jump {
  current(): { edit: Edit; view: { speed: number } }
  pause(): void
  seek(time: number): void
  now(): number
  plan(): Plan
}

export function bindJump(on: Jump): void {
  const dialog = document.querySelector<HTMLDialogElement>('#jump-dialog')!
  const field = dialog.querySelector<HTMLInputElement>('#jump-time')!
  const output = dialog.querySelector<HTMLInputElement>('#jump-output')!
  const timeline = dialog.querySelector<HTMLInputElement>('#jump-timeline')!
  const error = dialog.querySelector<HTMLElement>('#jump-error')!
  const format = (seconds: number) => clock(millis(seconds), 3)
  const clearError = () => { error.hidden = true; field.removeAttribute('aria-invalid') }
  const show = () => {
    clearError()
    const { edit, view } = on.current()
    const time = output.checked ? finishedTime(edit, on.plan(), on.now()) / view.speed : on.now()
    field.value = format(time)
    field.select()
  }
  document.getElementById('clock')!.onclick = () => {
    const { edit, view } = on.current()
    if (!edit.length) return
    on.pause()
    timeline.checked = true
    output.disabled = !on.plan().length
    dialog.querySelector('#jump-length')!.textContent = format(lengthOf(edit))
    dialog.querySelector('#jump-duration')!.textContent = format(outputEnd(on.plan()) / view.speed)
    dialog.showModal()
    show()
  }
  field.oninput = clearError
  timeline.onchange = output.onchange = show
  dialog.querySelector<HTMLButtonElement>('#jump-close')!.onclick = () => dialog.close()
  dialog.querySelector('form')!.onsubmit = event => {
    event.preventDefault()
    const { edit, view } = on.current()
    const time = parseTime(field.value)
    const at = time === null ? null : output.checked ? timelinePosition(edit, on.plan(), time, view.speed)
      : time <= Math.max(lengthOf(edit), millis(lengthOf(edit))) ? time : null
    if (at === null) {
      error.hidden = false
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      return
    }
    dialog.close()
    on.seek(at)
  }
}
