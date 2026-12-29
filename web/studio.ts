import { startOf, type Edit } from 'seamcut-timeline'

export function ripple(edit: Edit, index: number, change: (edit: Edit, time: number) => void, pause: () => void) {
  const next = edit.toSpliced(index, 1)
  if (!next.length) return
  pause()
  change(next, startOf(edit, index))
}

export const status = document.getElementById('status')!
const notes = status.parentElement!
export const saving = document.getElementById('saving')!
const progress = document.querySelector<HTMLProgressElement>('#progress')!

export function tell(message: string): void {
  if (status.parentElement !== notes) notes.append(status)
  status.textContent = message
}

export function exportResult(message: string): void {
  if (!message) return tell('')
  saving.after(status)
  status.textContent = message
}

export function startExport(label: string, save: HTMLButtonElement, stop: HTMLButtonElement) {
  tell('')
  progress.value = 0
  progress.labels[0]!.textContent = label
  saving.hidden = false
  if (document.activeElement === save) stop.focus({ preventScroll: true })
  save.disabled = true
  return progress
}

const inspector = document.getElementById('inspector')!
const clip = document.getElementById('clip-info')!

export function showAutosave(message = '', failed = false): void {
  document.getElementById('save-state')!.textContent = message
  document.getElementById('autosave-failed')!.hidden = !failed
}

export function inspectClip(index: number, name: string | undefined, label: string): void {
  const title = name ? label + ' ' + (index + 1) + ' · ' + name : ''
  if (clip.textContent !== title) clip.textContent = title
}

// Reveal properties without moving keyboard focus off the timeline.
function reveal(row: HTMLElement): void {
  inspector.querySelector('.selected-row')?.classList.remove('selected-row')
  row.classList.add('selected-row')
  if (inspector.scrollHeight > inspector.clientHeight) {
    inspector.scrollTop += row.getBoundingClientRect().top - inspector.getBoundingClientRect().top - 10
  }
}

document.getElementById('tracks')!.addEventListener('focusin', event => {
  const key = (event.target as HTMLElement).dataset['key']
  if (!key) return
  const [kind, index] = key.split('-')
  const row = document.getElementById(kind!)?.querySelectorAll('fieldset')[Number(index)]
  if (row) reveal(row)
})
document.getElementById('lane')!.addEventListener('focusin', () => reveal(document.getElementById('words')!))
for (const id of ['pieces', 'strip']) {
  const area = document.getElementById(id)!
  area.addEventListener('pointerdown', () => reveal(clip))
  area.addEventListener('focusin', () => reveal(clip))
}

const focusEdit = document.getElementById('focus-edit')!
focusEdit.onclick = () => {
  focusEdit.setAttribute('aria-pressed', String(focusEdit.getAttribute('aria-pressed') !== 'true'))
}
