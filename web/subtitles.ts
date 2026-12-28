// Reads subtitle files: SRT, WebVTT and SMI.
import type { Caption } from 'seamcut/editor'

/** How long the last text of an SMI file is shown if the file does not say it. */
const LAST_LENGTH = 5
const LETTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' }

export const isSubtitleFile = ({ name }: { readonly name: string }): boolean => /\.(srt|vtt|smi|sami)$/i.test(name)

const baseOf = (name: string): string => name.replace(/\.\w+$/, '').normalize().toLowerCase()

/** The number of the video that a subtitle file belongs to by its name, as `film.ko.srt` does to `film.mp4`, or -1. */
export function videoFor(name: string, videos: readonly string[]): number {
  const stem = baseOf(name)
  let best = -1, length = 0
  for (const [index, video] of videos.entries()) {
    const base = baseOf(video)
    if (!base || base.length < length || !stem.startsWith(base)) continue
    if (stem.length !== base.length && !/[. _-]/.test(stem[base.length]!)) continue
    best = base.length === length ? -1 : index
    length = base.length
  }
  return best
}

/** A sidecar supplied with a video belongs to that incoming file, even if a namesake is open. */
export function subtitleSource(name: string, videos: readonly File[], current: number | undefined, incoming: readonly File[]): number {
  const candidates = incoming.length ? incoming : videos
  const named = videoFor(name, candidates.map(file => file.name))
  if (!incoming.length) return named < 0 ? current ?? -1 : named
  const target = incoming.length === 1 ? incoming[0] : incoming[named]
  return target ? videos.indexOf(target) : -1
}

export const readSubtitles = async (file: Blob, language: string): Promise<Caption[]> => parse(decode(new Uint8Array(await file.arrayBuffer())), language)

/**
 * Old files do not say how their letters are stored. Other languages than Korean are rarely possible as
 * Korean, as most pairs of bytes stand for nothing there.
 * shortcut: Japanese and Chinese files have to be Unicode, until someone asks for others.
 */
export function decode(bytes: Uint8Array): string {
  const [a, b] = bytes
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  for (const name of ['utf-8', 'euc-kr']) {
    try {
      return new TextDecoder(name, { fatal: true }).decode(bytes)
    } catch {
      // The next one may fit.
    }
  }
  return new TextDecoder('windows-1252').decode(bytes)
}

export function parse(text: string, language: string): Caption[] {
  const lines = text.replace(/\r\n?/g, '\n')
  const found = /<sync\s/i.test(lines) ? parseSmi(lines, language) : parseSrt(lines)
  return found.filter(one => one.text && one.to > one.from).sort((a, b) => a.from - b.from)
}

const CLOCK = '(?:(\\d+):)?(\\d{1,2}):(\\d{2})[.,](\\d{1,3})'
const TIMES = new RegExp(`^[ \\t]*${CLOCK}[ \\t]*-->[ \\t]*${CLOCK}.*$`, 'gm')

const secondsOf = ([hours = '0', minutes, seconds, parts]: readonly (string | undefined)[]): number =>
  Number(hours) * 3600 + Number(minutes) * 60 + Number(`${seconds}.${parts}`)

/** WebVTT is written like SRT as far as it matters here. */
function parseSrt(lines: string): Caption[] {
  return [...lines.matchAll(TIMES)].map(match => {
    const body = lines.slice(match.index + match[0].length + 1).split(/\n[ \t]*\n/, 1)[0]!
    // An empty text is followed by the number and the times of the next one.
    const text = /^\s*\n|-->/.test(body) ? '' : body
    return { from: secondsOf(match.slice(1, 5)), to: secondsOf(match.slice(5, 9)), text: plain(text), place: placeIn(text) }
  })
}

/** A text is there until the next one, which can be empty. */
function parseSmi(lines: string, language: string): Caption[] {
  const syncs = [...lines.matchAll(/<sync\s+start\s*=\s*["']?(\d+)[^>]*>([\s\S]*?)(?=<sync\s|<\/body|$(?![\s\S]))/gi)]
  const texts = syncs.flatMap(([, start, body]) => {
    const parts = body!.split(/<p\b/i)
    return (parts.length > 1 ? parts.slice(1) : [`>${body}`]).map(part => {
      const end = part.indexOf('>')
      return { from: Number(start) / 1000, kind: /class\s*=\s*["']?(\w+)/i.exec(part.slice(0, end))?.[1]?.toLowerCase() ?? '', text: plain(part.slice(end + 1)) }
    })
  })
  // Files with several languages name them like KRCC and ENCC.
  const kinds = [...new Set(texts.map(({ kind }) => kind))]
  const wanted = kinds.find(kind => kind.startsWith(language[0]!)) ?? kinds[0]
  const own = texts.filter(({ kind }) => kind === wanted)
  return own.map(({ from, text }, i) => ({ from, to: own[i + 1]?.from ?? from + LAST_LENGTH, text }))
}

/** Some SRT files say with a number like that of a keypad where a text is shown. */
function placeIn(text: string): Caption['place'] {
  const number = Number(/\{\\an(\d)\}/.exec(text)?.[1] ?? 2)
  return number > 6 ? 'top' : number > 3 ? 'middle' : 'bottom'
}

const plain = (text: string): string => text
  .replace(/\{\\[^}]*\}/g, '')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<!--[\s\S]*?-->|<\/?[a-z\d][^<>]*>/gi, '')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));?/gi, (all, decimal, hex, name) =>
    (name ? LETTERS[name.toLowerCase()] ?? all : String.fromCodePoint(Math.min(0x10ffff, decimal ? Number(decimal) : parseInt(hex, 16)))))
  .split('\n').map(line => line.trim()).filter(Boolean).join('\n')
