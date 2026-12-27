import { obscure, rectangle, visibleAt, type Mask, framing, original, type View } from 'seamcut/editor'

const panel = document.getElementById('regions')!
const add = document.getElementById('add-region') as HTMLButtonElement

export class Regions {
  private readonly canvas = document.createElement('canvas')
  private view = original
  private end = 0
  private time = 0
  private readonly change: (view: View, key?: string) => void

  constructor(change: (view: View, key?: string) => void) {
    this.change = change
    this.canvas.id = 'mask-preview'
    this.canvas.width = 0
    this.canvas.setAttribute('aria-hidden', 'true')
    document.getElementById('picture')!.append(this.canvas)
    add.onclick = () => {
      const at = Math.floor(this.time * 100) / 100
      const duration = Math.max(.01, Math.ceil((this.end - at) * 100) / 100)
      const mask: Mask = { at, duration, kind: 'mosaic', width: 30, height: 30, x: 50, y: 50, strength: 6 }
      change({ ...this.view, masks: [...this.view.masks ?? [], mask] })
    }
  }

  show(view: View, end: number): void {
    this.end = end
    this.view = view
    const masks = view.masks ?? []
    add.disabled = !end || masks.length >= 32
    const rows = panel.querySelectorAll('fieldset')
    if (rows.length !== masks.length) {
      rows.forEach(row => row.remove())
      masks.forEach((_, i) => this.addRow(i))
    }
    panel.querySelectorAll('fieldset').forEach((row, i) => this.fill(row, masks[i]!))
    this.follow(this.time)
  }

  private fill(row: HTMLFieldSetElement, mask: Mask) {
    row.querySelector('select')!.value = mask.kind
    for (const input of row.querySelectorAll('input')) {
      input.value = String(mask[input.name as keyof Mask])
      if (input.type === 'range') input.nextElementSibling!.textContent = input.value + (input.name === 'strength' ? '' : '%')
    }
  }

  private addRow(index: number) {
    const row = panel.querySelector('template')!.content.firstElementChild!.cloneNode(true) as HTMLFieldSetElement
    row.querySelector('legend')!.append(' ' + (index + 1))
    row.querySelector('button')!.onclick = () => this.change({ ...this.view, masks: this.view.masks!.filter((_, i) => i !== index) })
    const update = (patch: Partial<Mask>, key?: string) => {
      const masks = this.view.masks!
      this.change({ ...this.view, masks: masks.with(index, { ...masks[index]!, ...patch }) }, key)
    }
    const kind = row.querySelector('select')!
    kind.onchange = () => update({ kind: kind.value as Mask['kind'] })
    for (const input of row.querySelectorAll('input')) {
      const range = input.type === 'range'
      input[range ? 'oninput' : 'onchange'] = () => {
        if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) return this.fill(row, this.view.masks![index]!)
        update({ [input.name]: input.valueAsNumber }, range ? 'region ' + index + input.name : undefined)
      }
    }
    panel.append(row)
  }

  follow(time: number) {
    this.time = time
    const masks = this.view.masks?.filter(mask => visibleAt(mask, time))
    const canvas = this.canvas
    if (!masks?.length) {
      if (canvas.width) canvas.width = 0
      return
    }
    const players = [...document.querySelectorAll<HTMLVideoElement>('#players video')]
      .filter(video => video.readyState >= 2 && (!video.inert || video.style.opacity))
      .sort((a, b) => Number(a.inert) - Number(b.inert))
    if (!players.length) return
    const { width, height } = framing(players[0]!.videoWidth, players[0]!.videoHeight, this.view)
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    pen.clearRect(0, 0, width, height)
    pen.save()
    pen.beginPath()
    for (const mask of masks) pen.rect(...rectangle(mask, width, height))
    pen.clip()
    pen.fillRect(0, 0, width, height)
    for (const video of players) {
      const { crop, w, h } = framing(video.videoWidth, video.videoHeight, this.view)
      pen.save()
      pen.globalAlpha = Number(video.style.opacity || '1') * Number(video.style.filter.match(/brightness\(([.\d]+)/)?.[1] ?? 1)
      pen.scale(width / crop.width, height / crop.height)
      pen.translate(w / 2 - crop.left, h / 2 - crop.top)
      pen.rotate(this.view.rotate * Math.PI / 180)
      pen.drawImage(video, -video.videoWidth / 2, -video.videoHeight / 2)
      pen.restore()
    }
    pen.restore()
    obscure(pen, masks, time)
  }
}
