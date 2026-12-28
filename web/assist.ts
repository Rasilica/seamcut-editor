import { AudioBufferSink } from 'mediabunny'
import type { Caption } from 'seamcut/editor'
import type { Edit, Piece } from 'seamcut-timeline'
import { ask } from './files.ts'
import { gaps, removeGaps } from './quiet.ts'
import { decode, readSubtitles } from './subtitles.ts'
import type { Video } from './video.ts'

interface Editor {
  edit: () => Edit
  here: () => number
  videoOf: (piece: Piece) => Video
  canCut: (video: Video) => Promise<boolean>
  change: (next: Edit) => void
  add: (source: number, captions: Caption[]) => void
  pause: () => void
  tell: (message: string) => void
}

interface Film {
  open(): Promise<void>
  match(bytes: Uint8Array, onread: () => void): Promise<{ output: Uint8Array }>
  close(): void
}

async function sync(video: File, subtitle: File, lang: string): Promise<Caption[]> {
  const url = new URL('./resubsync/film.js', import.meta.url)
  const { Film }: { Film: new (file: File) => Film } = await import(url.href)
  const film = new Film(video)
  try {
    await film.open()
    const bytes = new TextEncoder().encode(decode(new Uint8Array(await subtitle.arrayBuffer())))
    const { output } = await film.match(bytes, () => {})
    return await readSubtitles(new Blob([output.slice()]), lang)
  } finally {
    film.close()
  }
}

export async function quietParts(video: Video, piece: Piece) {
  const audio = video.source.audio[0]!
  const regions = await gaps(new AudioBufferSink(audio).buffers(piece.from, piece.to), piece.from, piece.to)
  const aligned: [number, number][] = []
  for (const [from, to] of regions) {
    const left = await video.single.at(from)
    const right = await video.single.at(to)
    // Round inward so the first and last sounds keep their margins.
    const start = left.timestamp < from ? left.timestamp + left.duration : left.timestamp
    if (start > piece.from && right.timestamp > start && right.timestamp < piece.to) aligned.push([start, right.timestamp])
  }
  return aligned
}

export function assist(quiet: HTMLButtonElement, align: HTMLButtonElement, input: HTMLInputElement, editor: Editor): void {
  const { lang } = document.documentElement
  const ko = lang === 'ko'
  const { tell } = editor

  async function run(subtitle?: File): Promise<void> {
    const edit = editor.edit()
    const index = editor.here()
    const piece = edit[index]
    if (!piece) return
    const video = editor.videoOf(piece)
    editor.pause()
    quiet.disabled = align.disabled = true
    try {
      if (subtitle) {
        tell(ko ? '원본 영상에 자막을 맞추는 중…' : 'Syncing subtitles to the source video…')
        const found = (await sync(video.file, subtitle, lang)).filter(one => one.from < video.length)
        if (edit !== editor.edit()) return
        if (!found.length) throw new Error('No matching cues')
        editor.add(piece.source, found)
        tell(ko ? `자막 ${found.length}개를 맞춰 넣었습니다.` : `Synced and added ${found.length} subtitles.`)
      } else {
        if (piece.isRemoved || video.source.audio.length !== 1 || !video.loudness || video.loudness.unavailable || !await editor.canCut(video)) {
          return tell(ko ? '소리 트랙이 하나이고 프레임 단위로 자를 수 있는 남겨 둔 조각을 선택하세요.' : 'Choose a kept piece with one readable audio track and frame-accurate cuts.')
        }
        tell(ko ? '현재 조각의 무음 구간을 찾는 중…' : 'Finding quiet gaps in this piece…')
        const regions = await quietParts(video, piece)
        if (edit !== editor.edit()) return
        if (!regions.length) return tell(ko ? '1초 이상 이어지는 무음 구간이 없습니다.' : 'No quiet gaps of at least one second.')
        editor.change(removeGaps(edit, index, regions))
        tell(ko ? `무음 구간 ${regions.length}곳을 뺐습니다. 한 번에 되돌릴 수 있습니다.` : `Removed ${regions.length} quiet gap(s). Undo restores them all.`)
      }
    } catch (error) {
      if (edit !== editor.edit()) return
      const message = subtitle ? (ko ? '자막을 맞출 수 없습니다.' : 'Could not sync subtitles.') : (ko ? '소리를 분석할 수 없습니다.' : 'Could not analyze the audio.')
      tell(message + ' ' + (error instanceof Error ? error.message : String(error)))
    } finally {
      quiet.disabled = align.disabled = false
    }
  }

  quiet.onclick = () => void run()
  align.onclick = () => void ask(input).then(([file]) => file && run(file))
}
