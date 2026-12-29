export const key = 'seamcut.local-counts.v1'

export function count(event: 'open' | 'export'): void {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return
    const {open, export: saved} = JSON.parse(raw)
    if (![open, saved].every(n => Number.isSafeInteger(n) && n >= 0)) return
    localStorage.setItem(key, JSON.stringify({
      open: open + Number(event === 'open'), export: saved + Number(event === 'export')
    }))
  } catch { console.warn('Local counts unavailable') }
}
