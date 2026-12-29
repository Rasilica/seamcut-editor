type Cue = { from: number, to: number, text: string }
type Span = [number, number]
export type Recipe = { version: 1, keep: Span[], captions: Cue[], portrait: boolean }

function check(value: unknown): asserts value {
  if (!value) throw Error('Invalid edit plan')
}

export function parseRecipe(raw: string, duration: number): Recipe {
  check(raw.length <= 1000000 && Number.isFinite(duration) && duration > 0)
  const data = JSON.parse(raw)
  check(data?.version === 1 && Object.keys(data).every(k => ['version','keep','captions','portrait'].includes(k)))
  const { keep = [[0,duration]], captions = [], portrait = false } = data
  check(typeof portrait === 'boolean' && Array.isArray(keep) && keep.length && keep.length <= 200)
  check(Array.isArray(captions) && captions.length <= 5000)
  let end = 0
  for (const span of keep) {
    check(Array.isArray(span) && span.length === 2 && span.every(Number.isFinite))
    const [a,b] = span
    check(a >= end && a < b && b <= duration)
    end = b
  }
  for (const c of captions) {
    check(c && Object.keys(c).length === 3 && typeof c.text === 'string' && c.text.trim() && c.text.length <= 2000)
    check(Number.isFinite(c.from) && Number.isFinite(c.to) && c.from >= 0 && c.from < c.to && c.to <= duration)
  }
  return { version:1, keep, captions, portrait }
}

export type Short = {from:number, to:number, title:string, description?:string, tags?:string[], keyword?:string}

export function parseShorts(raw:string, duration:number): Short[] {
  check(raw.length <= 100000 && Number.isFinite(duration) && duration > 0)
  const data = JSON.parse(raw)
  check(data && Object.keys(data).length === 1 && Array.isArray(data.shorts))
  check(data.shorts.length >= 1 && data.shorts.length <= 3)
  const seen = new Set<string>()
  const result: Short[] = []
  for (const item of data.shorts) {
    check(item && Object.keys(item).every(k=>['from','to','title','text','description','tags','keyword'].includes(k)))
    if ('text' in item) check(typeof item.text === 'string' && item.text.length <= 2000)
    const {from,to,title} = item
    check(Number.isFinite(from) && Number.isFinite(to) && from >= 0 && from < to && to <= duration && to-from <= 60)
    check(typeof title === 'string' && title.trim() && title.length <= 100)
    const key = from + '/' + to
    check(!seen.has(key))
    seen.add(key)
    const {description,tags,keyword} = item
    if (description !== undefined) check(typeof description==='string' && description.trim() && description.length<=500)
    if (keyword !== undefined) check(typeof keyword==='string' && keyword.trim() && keyword.length<=50)
    if (tags !== undefined) check(Array.isArray(tags) && tags.length<=8 &&
      tags.every((tag:unknown)=>typeof tag==='string' && /^#[\p{L}\p{N}_]{1,40}$/u.test(tag)))
    const {text:_, ...post} = item
    result.push(post)
  }
  return result
}

export function subtract(keep: Span[], gaps: Span[]): Span[] {
  let spans = keep
  for (const [a,b] of gaps) {
    spans = spans.flatMap(([x,y]): Span[] => y <= a || x >= b ? [[x,y]]
      : ([[x,Math.min(a,y)], [Math.max(x,b),y]] as Span[]).filter(([l,r]) => l < r))
    check(spans.length && spans.length <= 200)
  }
  return spans
}

export function wantsSilence(request:string) {
  return !/["“”]/.test(request) && /무음|silence/i.test(request)
}

export function suggest(request: string, duration: number, captions: Cue[]): Recipe {
  const q = request.toLowerCase()
  if (/["“”]/.test(q)) {
    const phrase = (q.match(/^(?:(?:remove|delete)\s+"([^"]+)"|"([^"]+)"\s*(?:삭제|제거)|“([^”]+)”\s*(?:삭제|제거))$/)?.slice(1).find(Boolean) ?? '').trim()
    check(phrase)
    const gaps = captions.filter(c=>c.text.toLowerCase().includes(phrase)).map(({from,to}):Span=>[from,to])
    return {version:1,keep:subtract([[0,duration]],gaps),captions,portrait:false}
  }
  const shorts = /쇼츠|shorts?|하이라이트|highlight/.test(q)
  const portrait = shorts || /세로|9:16|portrait/.test(q)
  const duplicate = /중복|반복|duplicate/.test(q)
  const last = /마지막|끝|last/.test(q)
  const seconds = q.match(/(\d+(?:\.\d+)?)\s*(?:초|s\b|seconds?)/)
  check(portrait || duplicate || /무음|silence|자막|caption/.test(q) || seconds && (last || /처음|앞|first/.test(q)))
  const length = Math.min(duration, Number(seconds?.[1] ?? (shorts ? 60 : duration)))
  let start = last ? duration - length : 0
  if (shorts && !last && !/처음|first/.test(q)) {
    const terms = q.split(/\s+/).filter(t => t.length > 1)
    let best = 0
    for (const c of captions) {
      const score = terms.filter(t => c.text.toLowerCase().includes(t)).length
      if (score > best) { best = score; start = Math.min(c.from, duration - length) }
    }
  }
  const gaps: Span[] = duplicate ? captions.flatMap((c,i): Span[] =>
    c.text.trim() === captions[i-1]?.text.trim() ? [[c.from,c.to]] : []) : []
  const keep = subtract([[start,Math.min(duration,start+length)]], gaps)
  return parseRecipe(JSON.stringify({version:1,keep,captions,portrait}),duration)
}
