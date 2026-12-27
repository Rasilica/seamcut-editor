import { isWriting } from './write.ts'

// A clicked button does not take the focus, so that the space bar goes on playing the video, as in Safari.
addEventListener('mousedown', event => {
  if (!(event.target instanceof Element) || !event.target.closest('button')) return
  event.preventDefault()
  if (isWriting(document.activeElement)) (document.activeElement as HTMLElement).blur()
})
// Nor does a list that was used with the mouse keep it.
addEventListener('change', ({ target }) => { if (target instanceof HTMLSelectElement && !target.matches(':focus-visible')) target.blur() })

const jump = document.querySelector<HTMLSelectElement>('#tool-jump')!
for (const panel of document.querySelectorAll<HTMLDetailsElement>('#inspector > details')) {
  jump.add(new Option(panel.querySelector('summary')!.textContent.trim(), panel.id))
}
jump.onchange = () => {
  if (!jump.value) return
  const panel = document.getElementById(jump.value) as HTMLDetailsElement
  jump.value = ''
  panel.open = true
  const heading = panel.querySelector('summary')!
  heading.focus({ preventScroll: true })
  heading.scrollIntoView({ block: 'center' })
}

interface Commands {
  pause(): void
  jump(by: number): void
  toggle(): void
  zoom(by: number): void
  move(by: -1 | 1): void
  travel(forward: boolean): void
  step(by: -1 | 1, seconds: boolean): void
  play(): void
  cut(): void
}

const ARROWS: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1 }
export function shortcuts(on: Commands) {
  const help = document.getElementById('key-dialog') as HTMLDialogElement
  const showHelp = () => { on.pause(); help.showModal() }
  document.getElementById('key-help')!.onclick = showHelp
  document.getElementById('close-keys')!.onclick = () => help.close()
  const keys: Record<string, () => void> = {
    '?': showHelp, '0': () => document.getElementById('fit')!.click(),
    j: () => on.jump(-5), l: () => on.jump(5), k: on.play,
    home: () => on.jump(-Infinity), end: () => on.jump(Infinity),
    delete: on.toggle, backspace: on.toggle,
    '+': () => on.zoom(1), '=': () => on.zoom(1), '-': () => on.zoom(-1),
  }
  addEventListener('keydown', event => {
    if (event.defaultPrevented || help.open || isWriting(event.target) || event.isComposing || event.keyCode === 229) return
    if (event.target instanceof HTMLElement && event.target.isContentEditable) return
    const key = event.key.toLowerCase()
    if (key === 's' && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && document.body.classList.contains('working')) {
      event.preventDefault()
      if (!event.repeat) document.getElementById('save-project')!.click()
      return
    }
    if ((key === 'z' && (event.metaKey || event.ctrlKey)) || (key === 'y' && event.ctrlKey)) {
      event.preventDefault()
      return on.travel(key === 'y' || event.shiftKey)
    }
    const target = event.target instanceof Element ? event.target : null
    const direction = ARROWS[event.key]
    if (event.metaKey || event.ctrlKey || target?.closest('select, input:not(#position):not(#volume)') || (target?.id === 'volume' && event.key !== ' ')) return
    if (event.altKey && !direction) return
    const control = target?.closest('button, a, summary')
    const act = direction ? () => event.altKey ? on.move(direction) : on.step(direction, event.shiftKey)
      : control ? undefined : event.key === ' ' ? on.play : event.key === 'Enter' ? on.cut : keys[key]
    if (!act) return
    event.preventDefault()
    if (event.repeat && (act === on.play || act === on.cut || act === on.toggle)) return
    act()
  })
}
