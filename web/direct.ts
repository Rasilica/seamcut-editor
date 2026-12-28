import { hitBox, visible, poseAt, type Inset, type Pose } from 'seamcut-compose'
import { lengths } from './timing.ts'

const zone = (y: number) => y < .33 ? 'top' : y > .67 ? 'bottom' : 'middle'
const shift = (value: number, delta: number, room: number) =>
  room < 1 ? value : Math.round(Math.min(100, Math.max(0, value + delta * 100 / room)))

export function direct(layers: () => readonly Inset[], clock: (i: number) => number,
  commit: (i: number, pose: Pose, time: number) => void) {
  const picture = document.getElementById('picture')!
  const enabled = document.getElementById('direct') as HTMLInputElement
  const place = document.getElementById('place') as HTMLSelectElement
  const title = picture.querySelector('canvas')!
  picture.onclick = event => { if (enabled.checked) event.stopPropagation() }
  picture.onpointerdown = event => {
    if (!enabled.checked || event.button || !event.isPrimary || document.body.classList.contains('playing')) return
    const { left, top, width, height } = picture.getBoundingClientRect()
    const x = event.clientX - left, y = event.clientY - top
    const before = layers()
    const position = document.getElementById('position') as HTMLInputElement
    const start = position.value
    let apply: ((dx: number, dy: number) => void) | undefined
    if (!place.matches(':disabled') && zone(y / height) === place.value && title.width && title.height) {
      const radius = Math.ceil(title.height * .06)
      const pixels = title.getContext('2d')!.getImageData(x * title.width / width - radius,
        y * title.height / height - radius, radius * 2, radius * 2)
      if (pixels.data.some((v, i) => i % 4 === 3 && v > 0)) apply = (_, dy) => {
        const next = zone((y + dy) / height)
        if (next === place.value) return
        place.value = next
        place.dispatchEvent(new Event('change', { bubbles: true }))
      }
    }
    for (let i = before.length - 1; !apply && i >= 0; i--) {
      const layer = before[i]!, time = clock(i)
      if (layer.off || !visible(layer, time, lengths.get(layer.file) ?? Infinity)) continue
      const pose = poseAt(layer, time)
      const hit = hitBox(layer, pose, width, height, x, y)
      if (!hit) continue
      const { w, h } = hit
      if (layer.locked) return
      apply = (dx, dy) => commit(i, { ...pose, x: shift(pose.x, dx, width - w), y: shift(pose.y, dy, height - h) }, time)
    }
    if (!apply) return
    const guide = document.createElement('i')
    guide.className = 'move-guide'
    picture.append(guide)
    picture.setPointerCapture(event.pointerId)
    const stop = () => {
      guide.remove()
      picture.onpointermove = picture.onpointerup = picture.onlostpointercapture = null
      window.removeEventListener('keydown', cancel)
      if (picture.hasPointerCapture(event.pointerId)) picture.releasePointerCapture(event.pointerId)
    }
    const cancel = (key: KeyboardEvent) => { if (key.key === 'Escape') stop() }
    window.addEventListener('keydown', cancel)
    picture.onlostpointercapture = stop
    picture.onpointermove = e => {
      guide.style.left = e.clientX - left + 'px'
      guide.style.top = e.clientY - top + 'px'
    }
    picture.onpointerup = e => {
      if (event.pointerId !== e.pointerId) return
      stop()
      const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY
      if (position.value === start && Math.hypot(dx, dy) >= 3 && before === layers() && enabled.checked && !document.body.classList.contains('playing')) apply(dx, dy)
    }
  }
}
