import type { AllWords, Bar } from './words.ts'
import { MAX_PROJECT } from './project.ts'

export function findWords(bars: Bar[], query: string) {
  const term = query.normalize()
  return term ? bars.filter(bar => bar.words.text.normalize().includes(term)) : []
}

export function replaceWords(all: AllWords, hits: Bar[], query: string, replacement: string): AllWords {
  const term = query.normalize()
  if (!term || !hits.length || term === replacement.normalize() || !replacement) return all
  const ids = new Set(hits.map(bar => bar.words.id))
  let remaining = MAX_PROJECT
  return all.map(word => {
    if (!ids.has(word.id)) return word
    const source = word.text.normalize()
    // Bound expansion before allocating a repeated replacement.
    for (let i = source.indexOf(term); i >= 0; i = source.indexOf(term, i + term.length)) {
      remaining -= replacement.length
      if (remaining < 0) throw new RangeError('Replacement too large')
    }
    return { ...word, text: source.replaceAll(term, () => replacement) }
  })
}

export function bindFindWords(bars: () => Bar[], words: () => AllWords, visit: (bar: Bar) => Promise<void>,
  change: (next: AllWords) => void, text: Record<string,string>) {
  const panel = document.querySelector<HTMLDetailsElement>('#find-words')!
  const query = panel.querySelector<HTMLInputElement>('#word-query')!
  const replacement = panel.querySelector<HTMLInputElement>('#word-replacement')!
  const result = panel.querySelector('output')!
  const [prev, next, apply] = panel.querySelectorAll('button')
  let hits: Bar[] = []
  let index = -1

  function buttons() {
    prev!.disabled = next!.disabled = !hits.length
    apply!.disabled = !hits.length || !replacement.value || replacement.value.normalize() === query.value.normalize()
  }
  function refresh() {
    index = -1
    hits = panel.open && query.value ? findWords(bars(), query.value) : []
    result.textContent = query.value ? text.matchCount! + hits.length : ''
    buttons()
  }
  function move(by: number) {
    if (!hits.length) return
    index = index < 0 ? (by > 0 ? 0 : hits.length - 1) : (index + by + hits.length) % hits.length
    const bar = hits[index]!
    result.textContent = (index + 1) + ' / ' + hits.length + ' · ' + bar.words.text
    void visit(bar)
  }
  panel.ontoggle = query.oninput = refresh
  replacement.oninput = buttons
  prev!.onclick = () => move(-1)
  next!.onclick = () => move(1)
  query.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      move(event.shiftKey ? -1 : 1)
    }
  }
  apply!.onclick = () => {
    try {
      const updated = replaceWords(words(), hits, query.value, replacement.value)
      if (updated === words()) return
      change(updated)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      result.textContent = text.replaceLimit!
      return
    }
    result.textContent = text.changedWords! + hits.length
  }
  return refresh
}
