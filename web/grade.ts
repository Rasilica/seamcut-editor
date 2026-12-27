import { matrix, neutral, type Grade } from 'seamcut/editor'

const presets: Record<string, Grade> = {
  original: neutral,
  mono: { ...neutral, saturation: -100 },
  vivid: { ...neutral, saturation: 35, contrast: 12 },
  warm: { ...neutral, warmth: 48, brightness: 5 },
  cool: { ...neutral, warmth: -48, contrast: 5 },
}
const keys = Object.keys(neutral) as (keyof Grade)[]
const slider = (key: keyof Grade) => document.getElementById(key) as HTMLInputElement

export class Grading {
  private readonly preset = document.getElementById('preset') as HTMLSelectElement
  private readonly reset = document.getElementById('reset-grade') as HTMLButtonElement
  private grade = neutral

  constructor(change: (grade: Grade, key?: string) => void) {
    this.reset.onclick = () => change(neutral)
    this.preset.onchange = () => change(presets[this.preset.value]!)
    for (const key of keys) {
      const input = slider(key)
      input.oninput = () => change({ ...this.grade, [key]: input.valueAsNumber }, key)
    }
  }

  show(grade = neutral): void {
    this.grade = grade
    const colors = matrix(grade)
    if (colors) document.getElementById('tint')!.setAttribute('values', colors.join(' '))
    document.getElementById('players')!.classList.toggle('graded', !!colors)
    this.reset.disabled = !colors
    this.preset.value = Object.keys(presets).find(name => keys.every(key => presets[name]![key] === grade[key])) ?? 'custom'
    for (const key of keys) {
      const input = slider(key)
      input.value = String(grade[key])
      input.nextElementSibling!.textContent = input.value
    }
  }
}
