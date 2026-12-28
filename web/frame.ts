import { automatic, exporting, type OutputSettings, changed, framing, original, type View } from 'seamcut/editor'
import { Grading } from './grade.ts'
import type { Video } from './video.ts'

const field = (id: string) => document.getElementById(id) as HTMLInputElement | HTMLSelectElement

export class Framing {
  private view = original
  private readonly grading: Grading
  private readonly audio = (['gate', 'normalize', 'duck'] as const).map(key => ({ key, box: document.getElementById(key) as HTMLInputElement }))
  private readonly picture = document.getElementById('picture')!
  private readonly edge = field('output-edge')
  private readonly fps = field('output-fps')
  private readonly quality = field('output-quality')
  private readonly controls = {
    speed: field('speed'), rotate: field('rotate'), ratio: field('ratio'),
    zoom: field('magnify'), x: field('pan-x'), y: field('pan-y'),
  }

  constructor(change: (view: View, key?: string) => void) {
    for (const { key, box } of this.audio) box.onchange = () => {
      const audio = this.view.audio ?? { gate: false, normalize: false, duck: false }
      change({ ...this.view, audio: { ...audio, [key]: box.checked } })
    }
    for (const input of [this.edge, this.fps, this.quality]) input.onchange = () => {
      const output: OutputSettings = {
        edge: Number(this.edge.value) as OutputSettings['edge'],
        fps: Number(this.fps.value) as OutputSettings['fps'],
        quality: this.quality.value as OutputSettings['quality'],
      }
      change({ ...this.view, output })
    }
    field('reset-output').onclick = () => change({ ...this.view, output: automatic })
    this.grading = new Grading((grade, key) => change({ ...this.view, grade }, key))
    const { speed, rotate, ratio, zoom, x, y } = this.controls
    for (const control of Object.values(this.controls)) {
      control.oninput = () => change({
        ...this.view, speed: Number(speed.value), rotate: Number(rotate.value) as View['rotate'], ratio: ratio.value as View['ratio'],
        zoom: Number(zoom.value), x: Number(x.value), y: Number(y.value),
      }, control.type === 'range' ? control.id : undefined)
    }
    document.getElementById('reset-view')!.onclick = () => change({ ...this.view, ...original })
  }

  show(view: View, video: Video): void {
    this.view = view
    this.grading.show(view.grade)
    for (const { key, box } of this.audio) box.checked = !!view.audio?.[key]
    const { width, height, crop, w, h } = framing(video.width, video.height, view)
    const { edge, fps, quality } = view.output ?? automatic
    this.edge.value = String(edge)
    this.fps.value = String(fps)
    this.quality.value = quality
    field('reset-output').disabled = !exporting(view.output)
    document.getElementById('output-size')!.textContent = width + ' × ' + height + (fps ? ' · ' + fps + ' fps' : '')
    const { style } = this.picture
    style.setProperty('--shape', String(width / height))
    style.setProperty('--native-width', width + 'px')
    const side = view.rotate % 180 !== 0
    const percent = (n: number) => n * 100 + '%'
    const dx = ((w - crop.width) / 2 - crop.left) / (side ? h : w)
    const dy = ((h - crop.height) / 2 - crop.top) / (side ? w : h)
    style.setProperty('--frame-width', percent(side ? h / crop.height * height / width : w / crop.width))
    style.setProperty('--frame-height', percent(side ? w / crop.width * width / height : h / crop.height))
    style.setProperty('--frame-transform', 'translate(' + percent(dx) + ', ' + percent(dy) + ') rotate(' + view.rotate + 'deg)')
    for (const player of this.picture.querySelectorAll('video')) {
      player.defaultPlaybackRate = player.playbackRate = view.speed
      player.preservesPitch = view.speed === 1
    }
    for (const key of Object.keys(this.controls) as (keyof typeof this.controls)[]) this.controls[key].value = String(view[key])
    this.controls.x.disabled = crop.width >= w
    this.controls.y.disabled = crop.height >= h
    document.getElementById('view-size')!.textContent = width + ' × ' + height + ' · ' + Math.round(view.zoom * 100) + '%'
    field('reset-view').disabled = !changed({ ...view, grade: undefined, masks: undefined, output: undefined }) && !view.x && !view.y
  }
}
