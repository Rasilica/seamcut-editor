import { clock } from 'seamcut-timeline'

const intervals = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]
const labelSpace = 90

/** Major ticks are anchored at time zero; scrolling only changes which ones are visible. */
export function timeScale(duration: number, scale: number, left: number, width: number) {
  const step = intervals.find(seconds => seconds * scale >= labelSpace) ?? Math.ceil(labelSpace / scale / 3600) * 3600
  const spacing = step * scale
  const digits = step < .1 ? 2 : step < 1 ? 1 : 0
  const labels: { x: number; text: string }[] = []
  const right = Math.min(duration * scale, left + width + spacing)
  for (let i = Math.max(0, Math.floor(left / spacing)); i * spacing < right; i++) {
    labels.push({ x: i * spacing, text: clock(i * step, digits) })
  }
  return { step, labels }
}

export function filmRuler(ruler: HTMLElement) {
  let previous = ''
  return (duration: number, scale: number, left: number, width: number) => {
    const { step, labels } = timeScale(duration, scale, left, width)
    const key = [scale, step, labels[0]?.x, labels.length].join('/')
    if (key === previous) return
    previous = key
    ruler.style.setProperty('--tick', step * scale / (step % 3 === 0 && step !== 15 ? 6 : 5) + 'px')
    const existing = new Map([...ruler.querySelectorAll('span')].map(span => [span.textContent, span]))
    const keep = new Set(labels.map(tick => tick.text))
    for (const [text, span] of existing) if (!keep.has(text)) span.remove()
    labels.forEach(({ x, text }, index) => {
      const label = existing.get(text) ?? document.createElement('span')
      if (!label.textContent) label.textContent = text
      label.style.left = x + 'px'
      if (label !== ruler.children[index]) ruler.insertBefore(label, ruler.children[index] ?? null)
    })
  }
}
