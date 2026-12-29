const key = 'seamcut.local-counts.v1'
const el = id => document.getElementById(id)
const ko = document.documentElement.lang === 'ko'
const opt = el('opt'), include = el('include'), totals = el('totals'), preview = el('preview')
function update() {
  preview.textContent = [el('note').value.trim(), include.checked ? totals.textContent : ''].filter(Boolean).join('\n\n')
  el('copy').disabled = !preview.textContent
  el('msg').textContent = ''
}
function refresh(action) {
  try {
    if (action === 'reset') localStorage.setItem(key, '{"open":0,"export":0}')
    if (action === 'off') localStorage.removeItem(key)
    const data = JSON.parse(localStorage.getItem(key))
    opt.checked = !!data
    totals.textContent = data ? (ko ? `열기 ${Number(data.open)}회 · MP4 생성 ${Number(data.export)}회` : `Opens ${Number(data.open)} · MP4 renders ${Number(data.export)}`) : ''
  } catch {
    opt.checked = false
    opt.disabled = true
    totals.textContent = ko ? '저장소를 사용할 수 없습니다.' : 'Storage unavailable.'
  }
  include.disabled = el('reset').disabled = !opt.checked
  if (!opt.checked) include.checked = false
  update()
}
opt.onchange = () => refresh(opt.checked ? 'reset' : 'off')
el('reset').onclick = () => refresh('reset')
include.onchange = el('note').oninput = update
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(preview.textContent)
    el('msg').textContent = ko ? '복사했습니다.' : 'Copied.'
  } catch {
    el('msg').textContent = ko ? '미리보기에서 직접 복사하세요.' : 'Copy the preview manually.'
  }
}
window.onpageshow = window.onstorage = () => refresh()
refresh()
