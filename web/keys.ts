import { matchesShortcut } from './key-search.ts'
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

export type CutResult = 'here' | 'moved' | 'unchanged'

// A scrub can move away from a pending split. Only piece actions need its right half.
export function cutCommands(cut: (side?: "from" | "to") => Promise<CutResult | void>, fail: (error: unknown) => void, position: () => [object, number]) {
  type Command = (result: CutResult) => void
  let pending: { edit: object; time: number; commands: Command[] } | undefined
  function requestCut(side?: "from" | "to") {
    const [edit, time] = position()
    if (pending?.edit === edit && pending.time === time) return
    const commands: Command[] = []
    pending = { edit, time, commands }
    void cut(side).then(result => {
      if (pending?.commands !== commands || !result) return
      pending = undefined
      for (const command of commands) command(result)
    }).catch(fail).finally(() => {
      if (pending?.commands === commands) pending = undefined
    })
  }
  const afterCut = (command: () => void, scope: 'piece' | 'history' | 'save' = 'piece') => () => {
    if (!pending) return command()
    pending.commands.push(result => {
      if (scope === 'save' || result === 'here' || (scope === 'history' && result === 'moved')) command()
    })
  }
  return { requestCut, afterCut }
}

interface Commands {
  pause(): void
  selectClip(): void
  jump(by: number): void
  ripple(): void
  toggle(): void
  zoom(by: number): void
  move(by: -1 | 1): void
  travel(forward: boolean): void
  step(by: -1 | 1, seconds: boolean): void
  play(): void
  cut(): void
  precision(key: string): void
}

const ARROWS: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1 }
export function shortcuts(on: Commands) {
  const help = document.getElementById('key-dialog') as HTMLDialogElement
  const search = help.querySelector<HTMLInputElement>('#key-search')!
  const count = help.querySelector<HTMLElement>('#key-count')!
  const rows = help.querySelectorAll<HTMLElement>('#key-list > div')
  function filterKeys() {
    let shown = 0
    for (const row of rows) {
      row.hidden = !matchesShortcut(row.textContent!, search.value)
      if (!row.hidden) shown++
    }
    count.textContent = shown ? shown + ' / ' + rows.length : count.dataset.empty!
  }
  search.oninput = filterKeys
  const showHelp = () => {
    on.pause()
    search.value = ''
    filterKeys()
    help.showModal()
    help.scrollTop = 0
    help.querySelector("dl")!.scrollTop = 0
  }
  document.getElementById('key-help')!.onclick = showHelp
  document.getElementById('close-keys')!.onclick = () => help.close()
  const keys: Record<string, () => void> = {
    g: () => document.getElementById('clock')!.click(), '0': () => document.getElementById('fit')!.click(),
    i: () => document.getElementById('mark-in')!.click(), o: () => document.getElementById('mark-out')!.click(),
    j: () => on.jump(-5), l: () => on.jump(5), k: on.play,
    home: () => on.jump(-Infinity), end: () => on.jump(Infinity),
    delete: on.toggle, backspace: on.toggle,
    '+': () => on.zoom(1), '=': () => on.zoom(1), '-': () => on.zoom(-1),
  }
  const width = help.querySelector<HTMLSelectElement>('#panel-width')!
  const dock = help.querySelector<HTMLSelectElement>('#dock')!
  const split = help.querySelector<HTMLSelectElement>('#split-key')!
  const label = help.querySelector<HTMLElement>('#desk-status')!
  const key = 'seamcut.desk.v1'
  const warning = document.documentElement.lang === 'ko' ? '브라우저 설정 저장소를 사용할 수 없습니다.' : 'Browser preferences unavailable.'
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (['20','24','28'].includes(saved?.width)) width.value = saved.width
    if (saved?.dock === 'left') dock.value = 'left'
    if (saved?.split === 'b' || saved?.split === 'c') split.value = saved.split
    if (saved?.focus === true) document.getElementById('focus-edit')!.setAttribute('aria-pressed','true')
    if (saved?.collapsed === true) document.querySelector<HTMLDetailsElement>('#drawer')!.open = false
  } catch { label.textContent = warning }
  const drawer = document.querySelector<HTMLDetailsElement>('#drawer')!
  const focus = document.getElementById('focus-edit')!
  function updateDesk() {
    document.body.style.setProperty('--desk-width',width.value==='auto'?'':width.value+'rem')
    document.body.dataset.dock = dock.value
    const letter = split.value.toUpperCase()
    document.querySelector('#cut kbd')!.textContent = document.getElementById('split-hint')!.textContent = letter
    document.getElementById('cut')!.setAttribute('aria-keyshortcuts','Enter Control+K Meta+K Meta+B '+letter)
  }
  function storeDesk() {
    updateDesk()
    if (help.open) filterKeys()
    try {
      localStorage.setItem(key, JSON.stringify({width:width.value,dock:dock.value,split:split.value,
        focus:focus.getAttribute('aria-pressed')==='true',collapsed:!drawer.open}))
      label.textContent = ''
    } catch { label.textContent = warning }
  }
  updateDesk()
  width.onchange = dock.onchange = split.onchange = storeDesk
  drawer.addEventListener('toggle',storeDesk)
  focus.addEventListener('click',storeDesk)
  addEventListener('keydown', event => {
    if (event.defaultPrevented || document.querySelector('dialog[open]') || isWriting(event.target) || event.isComposing || event.keyCode === 229) return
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
    const blade = (key === 'k' && event.ctrlKey !== event.metaKey) || (key === 'b' && event.metaKey && !event.ctrlKey)
    if (blade && !event.shiftKey && !event.altKey && !target?.closest('input, select, textarea')
        && document.body.classList.contains('working')) {
      event.preventDefault()
      if (!event.repeat) on.cut()
      return
    }
    const direction = ARROWS[event.key]
    if (event.metaKey || event.ctrlKey || target?.closest('select, input:not(#position):not(#volume)') || (target?.id === 'volume' && event.key !== ' ')) return
    if (event.altKey && !direction) return
    if (key === 'escape' && !target?.closest('#pieces, #lane, #tracks, .end') && !document.getElementById('range-tools')!.hidden) {
      event.preventDefault()
      document.getElementById('range-close')!.click()
      return
    }
    // Export and Stop pass focus to one another while Enter can still be down.
    if (event.repeat && key === 'enter' && target?.closest('#save, #stop')) return event.preventDefault()
    if (key === 'enter' && !event.shiftKey && target?.closest('#pieces button')) {
      event.preventDefault()
      if (!event.repeat) on.selectClip()
      return
    }
    if (key === '?') {
      event.preventDefault()
      if (!event.repeat) showHelp()
      return
    }
    const control = target?.closest('button, a, summary')
    if (!control && !event.shiftKey && !target?.closest('#lane, #tracks, .end, #pieces') &&
        ['q', 'w', 'm', '[', ']', 'arrowup', 'arrowdown'].includes(key)) {
      event.preventDefault()
      if (!event.repeat || key.length > 1) on.precision(key)
      return
    }
    const act = direction ? () => event.altKey ? on.move(direction) : on.step(direction, event.shiftKey)
      : control ? undefined : event.shiftKey && key === 'delete' ? on.ripple : event.key === ' ' ? on.play : event.key === 'Enter' || key === split.value ? on.cut : keys[key]
    if (!act) return
    event.preventDefault()
    if (event.repeat && (key === 'i' || key === 'o' || act === on.play || act === on.cut || act === on.toggle || act === on.ripple)) return
    act()
  })
}
