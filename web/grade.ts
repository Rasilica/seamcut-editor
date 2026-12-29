import {looks} from './looks.ts'
import type {Looks} from './studio-tools.ts'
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
  private readonly compare = document.getElementById('compare-grade') as HTMLButtonElement
  private readonly reset = document.getElementById('reset-grade') as HTMLButtonElement
  private grade:Grade & {look?:Looks} = neutral
  private readonly showLook:ReturnType<typeof looks>

  constructor(change: (grade: Grade, key?: string) => void) {
    this.showLook=looks(look=>{const value={...this.grade,look};change(value)})
    this.compare.onclick = () => this.preview(this.compare.getAttribute('aria-pressed') !== 'true')
    const panel = document.getElementById('grading') as HTMLDetailsElement
    panel.addEventListener('toggle', () => { if (!panel.open) this.preview(false) })
    this.reset.onclick = () => change(neutral)
    this.preset.onchange = () => change(presets[this.preset.value]!)
    for (const key of keys) {
      const input = slider(key)
      input.oninput = () => change({ ...this.grade, [key]: input.valueAsNumber }, key)
    }
  }

  private preview(before: boolean) {
    this.compare.setAttribute('aria-pressed',String(before))
    document.getElementById('players')!.classList.toggle('graded', !this.compare.disabled && !before)
  }

  show(grade = neutral): void {
    this.grade = grade
    this.showLook(this.grade.look)
    const colors = matrix(grade)
    if (colors) document.getElementById('tint')!.setAttribute('values', colors.join(' '))
    this.compare.disabled = this.reset.disabled = !colors
    this.preview(false)
    this.preset.value = this.grade.look ? "custom" : Object.keys(presets).find(name => keys.every(key => presets[name]![key] === grade[key])) ?? 'custom'
    for (const key of keys) {
      const input = slider(key)
      input.value = String(grade[key])
      input.nextElementSibling!.textContent = input.value
    }
  }
}
