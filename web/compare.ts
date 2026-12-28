import type { Recipe } from './recipe.ts'
import { addressOf, forget } from './stage.ts'

export function compare(root: HTMLElement, file: File, from: number, duration: number,
  plan: Recipe, t: (ko:string,en:string)=>string) {
  root.innerHTML = `<div class="compare-frame"><video muted playsinline disablepictureinpicture></video><span></span></div>
    <div class="compare-controls">
      <button id="original-plan">${t('원본','Original')}</button>
      <button id="edited-plan">${t('편집안','Edited')}</button>
      <button id="play-plan" disabled></button>
      <small></small>
    </div>`
  const video = root.querySelector('video')!
  const subtitle = root.querySelector('span')!
  const clock = root.querySelector('small')!
  const original = root.querySelector<HTMLButtonElement>('#original-plan')!
  const edited = root.querySelector<HTMLButtonElement>('#edited-plan')!
  const play = root.querySelector<HTMLButtonElement>('#play-plan')!
  const url = addressOf(file)
  let spans = plan.keep
  let index = 0
  let animation = 0
  let finished = false
  function pause() {
    cancelAnimationFrame(animation)
    video.pause()
    play.textContent = t('재생','Play')
  }
  function draw() {
    const time = video.currentTime-from
    clock.textContent = Math.max(0,time).toFixed(2)+'s · '+(index+1)+'/'+spans.length
    subtitle.textContent = spans === plan.keep
      ? plan.captions.filter(c=>c.from<=time && time<c.to).map(c=>c.text).join('\n') : ''
  }
  function next() {
    if (index+1 === spans.length) {
      pause()
      finished = true
    } else {
      video.currentTime = from + spans[++index]![0]
    }
  }
  function tick() {
    if (video.paused) return
    if (!video.seeking && video.currentTime >= from+spans[index]![1]) next()
    if (!video.seeking) draw()
    if (!video.paused) animation = requestAnimationFrame(tick)
  }
  function choose(showEdit:boolean) {
    pause()
    original.setAttribute('aria-pressed',String(!showEdit))
    edited.setAttribute('aria-pressed',String(showEdit))
    root.classList.toggle('vertical',showEdit && plan.portrait)
    spans = showEdit ? plan.keep : [[0,duration]]
    index = 0
    finished = false
    if (video.readyState) video.currentTime = from+spans[0]![0]
    draw()
  }
  function failed() {
    pause()
    clock.textContent = t('미리보기 불가','Preview unavailable')
  }
  original.onclick = () => choose(false)
  edited.onclick = () => choose(true)
  play.onclick = () => {
    if (!video.paused) return pause()
    if (finished) choose(spans === plan.keep)
    video.muted = true
    play.textContent = t('일시정지','Pause')
    void video.play().catch(e=>{ if (e.name !== 'AbortError') failed() })
    tick()
  }
  video.onloadedmetadata = () => {
    choose(spans === plan.keep)
    play.disabled = false
  }
  video.onseeked = draw
  video.onended = next
  video.onerror = failed
  video.muted = true
  choose(true)
  video.src = url
  return () => {
    pause()
    video.onloadedmetadata = video.onseeked = video.onended = video.onerror = null
    video.removeAttribute('src')
    video.load()
    forget(url)
    root.replaceChildren()
  }
}
