const mainGains=new Gains()
export function mainTone(eq?:import("./tone.ts").EQ){mainGains.all(eq)}
// Plays the pieces one after the other. Two players take turns: while one plays, the other one already
// waits at the beginning of the next part, or comes in over it.
import { onScreenAt, pictureLevel, soundLevel } from 'seamcut/editor'
import { nextKept, partIndex, type Edit, type Piece, type Plan } from 'seamcut-timeline'
import { indexOfId, playingIndex } from './timing.ts'
import { Gains } from './gains.ts'

interface Player {
  readonly video: HTMLVideoElement
  file: File | null
  isLoaded: Promise<boolean>
  /** Lets `isLoaded` resolve when something else is to be loaded. */
  giveUp(): void
}

export interface Playing {
  edit(): Edit
  plan(): Plan
  fileOf(piece: Piece): File
  /** Called for every picture that is played, with the time in the video of the piece. */
  onTime(index: number, time: number): void
  /** Called when playing begins and when it ends. */
  onChange(isPlaying: boolean): void
  onError(error: unknown): void
}

const SEEK_LIMIT_MS = 3000
/** A time in the address has to be above 0. Without one, phones show nothing before the video is played. */
const LEAST_TIME = 0.001
const MOST_SEEKS = 3
const SAME = 0.0005
const FORGET_MS = 10_000
/** Seeking to the border of two pictures shows one in some browsers and the other one in others. */
const INTO_PICTURE = 0.004

/** Firefox plays MOV files, but only by the name of MP4. */
export const addressOf = (file: File): string =>
  URL.createObjectURL(file.type === 'video/quicktime' ? file.slice(0, file.size, 'video/mp4') : file)

/** Later, as Safari complains if it is still reading. */
export const forget = (address: string): void => void setTimeout(() => URL.revokeObjectURL(address.replace(/#.*/, '')), FORGET_MS)

const waitForSeek = (video: HTMLVideoElement): Promise<void> => new Promise(resolve => {
  const done = () => {
    clearTimeout(timer)
    video.removeEventListener('seeked', done)
    video.removeEventListener('emptied', done)
    resolve()
  }
  const timer = setTimeout(done, SEEK_LIMIT_MS)
  video.addEventListener('seeked', done)
  video.addEventListener('emptied', done)
})

/** Lets a player begin at `time`. Resolves with false when the browser cannot play the file. */
function load(player: Player, file: File, time = 0): Promise<boolean> {
  if (player.file === file) return player.isLoaded
  unload(player)
  player.file = file
  const { video } = player
  return player.isLoaded = new Promise(resolve => {
    player.giveUp = () => resolve(false)
    video.onloadedmetadata = () => resolve(video.videoWidth > 0)
    video.onerror = () => resolve(false)
    video.src = `${addressOf(file)}#t=${Math.max(LEAST_TIME, time)}`
  })
}

function unload(player: Player): void {
  const { src } = player.video
  player.file = null
  player.giveUp()
  if (!src) return
  player.video.onloadedmetadata = player.video.onerror = null
  player.video.removeAttribute('src')
  player.video.load() // Else Safari complains that what it is loading is gone.
  forget(src)
}

const makePlayer = (): Player => {
  const video = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto', muted: true })
  return { video, file: null, isLoaded: Promise.resolve(false), giveUp() {} }
}

export async function canPlay(file: File): Promise<boolean> {
  const player = makePlayer()
  const can = await load(player, file)
  unload(player)
  return can
}

async function seek(player: Player, time: number): Promise<void> {
  const { video, file } = player
  // Safari goes to the time in the address later than one may think, even when it was sent elsewhere already.
  for (let i = 0; i < MOST_SEEKS && (video.seeking || Math.abs(video.currentTime - time) >= SAME); i++) {
    const shown = waitForSeek(video)
    video.currentTime = time
    await shown
    if (player.file !== file) return
  }
}

// Keep a single extra decoder active while the visible SD thumbnails are being sampled.
let sampling = Promise.resolve()

export function previewPictures(file: File, times: readonly number[], height: number, signal: AbortSignal) {
  const batch = sampling.then(() => samplePaused(file, times, height, signal))
    .catch(error => { if (!signal.aborted) console.warn('Using decoded thumbnails', error) })
  sampling = batch.then(() => {})
  return batch
}

async function samplePaused(file: File, times: readonly number[], height: number, signal: AbortSignal) {
  if (signal.aborted) return
  const player = makePlayer()
  const { video } = player
  const close = () => unload(player)
  signal.addEventListener('abort', close, { once: true })
  const timer = setTimeout(close, 2 * SEEK_LIMIT_MS)
  try {
    if (!await load(player, file)) return
    const width = Math.round(height * video.videoWidth / video.videoHeight)
    if (!Number.isFinite(width) || width < 1 || width > 2048) return
    const frames: HTMLCanvasElement[] = []
    for (const time of times) {
      const at = Math.max(0, Math.min(video.duration - INTO_PICTURE, time + INTO_PICTURE))
      await seek(player, at)
      if (!player.file || video.readyState < 2 || video.seeking || Math.abs(video.currentTime - at) > INTO_PICTURE) return
      const canvas = Object.assign(document.createElement('canvas'), { width, height })
      const pen = canvas.getContext('2d')
      if (!pen) return
      pen.drawImage(video, 0, 0, width, height)
      if (!pen.getImageData(width >> 1, height >> 1, 1, 1).data[3]) return
      frames.push(canvas)
    }
    return frames
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', close)
    close()
  }
}

type Planned = Plan[number]

/** Whether the same player can go on from one part to the next. */
const isSeamless = (part: Planned, next: Planned): boolean =>
  part.source === next.source && Math.abs(part.to - next.from) <= SAME && !next.blend

const shapeOf = ({ video }: Player): number => video.videoWidth / video.videoHeight

function mixPictures(under: Player, over: Player, level: number): void {
  over.video.style.zIndex = '1'
  over.video.style.opacity = String(level)
  // Fade the area left uncovered by an incoming picture with a different shape.
  if (Math.abs(shapeOf(under) - shapeOf(over)) > 0.01) under.video.style.opacity = String(1 - level)
  else if (under.video.inert) under.video.style.opacity = '1'
}

export class Stage {
  isPlaying = false
  private readonly playing: Playing
  private front = makePlayer()
  private back = makePlayer()
  private isUnlocked = false
  private frame = 0
  /** The piece that is played. */
  private id = 0
  /** While the next piece is not ready, nothing is played. */
  private isWaiting = false
  private prepared: { key: string; isReady: Promise<void>; isDone: boolean } | null = null
  /** Whether the player of the next part is shown over the other one already. */
  private isBlending = false
  private incomingSelected = false
  private readonly gains = mainGains
  /** Counts up whenever something else is to be played, so that what is still waiting gives up. */
  private turn = 0

  constructor(place: HTMLElement, playing: Playing) {
    this.playing = playing
    for (const player of [this.front, this.back]) {
      const { video } = player
      video.setAttribute('aria-label', place.dataset['label']!)
      // Such as by the button of a headphone.
      video.onpause = () => { if (this.isPlaying && !this.isWaiting && this.front === player && !video.ended) this.pause() }
      place.append(video)
    }
    this.back.video.inert = true
  }

  mute(muted: boolean): void {
    if (!muted && this.front.video.muted) this.tune()
    this.front.video.muted = this.back.video.muted = muted
    this.gains.mute(muted)
  }

  /** Return the output time for captions. Trimming can also show a frame outside the edit. */
  async show(file: File, time: number, frame?: { id: number | null; timestamp: number }): Promise<number | undefined> {
    if (this.isPlaying) return
    const turn = ++this.turn
    const player = this.front.file === file ? this.front : this.back
    this.prepared = null
    if (!(await load(player, file, time)) || turn !== this.turn) return
    await seek(player, time)
    if (turn !== this.turn || player.file !== file) return
    const plan = this.playing.plan()
    const part = frame && frame.id !== null ? plan[partIndex(plan, frame.id)] : undefined
    if (!part || !frame) {
      this.showPlayer(player, false)
      return
    }
    const at = part.at + Math.max(0, frame.timestamp - part.from)
    const [under, over] = onScreenAt(plan, at, SAME)
    const incoming = part === over
    const other = under && over && (incoming ? under : over)
    const back = player === this.front ? this.back : this.front
    const ready = other && await this.align(back, other, at, turn)
    if (turn !== this.turn) return
    // Apply both players together so a slow second seek never flashes the unblended picture.
    this.showPlayer(player, !!ready)
    if (other && over && ready) {
      this.incomingSelected = incoming
      this.isBlending = true
      mixPictures(incoming ? back : player, incoming ? player : back, pictureLevel(over, at - over.at))
      this.gains.set(back.video, soundLevel(other, at - other.at))
    } else {
      const light = pictureLevel(part, at - part.at)
      if (light < 1) player.video.style.filter = `brightness(${light})`
    }
    return at
  }

  private showPlayer(player: Player, keepBack: boolean): void {
    if (player === this.front) return this.reset()
    this.swap()
    if (!keepBack) unload(this.back)
  }

  private async align(player: Player, part: Planned, at: number, turn: number): Promise<boolean> {
    const file = this.playing.fileOf(this.firstOf(part))
    const time = part.from + Math.max(0, at - part.at) + INTO_PICTURE
    if (!(await load(player, file, time)) || turn !== this.turn) return false
    await seek(player, time)
    return player.file === file
  }

  /** Has to be called while a click is handled, as phones do not let a page play videos at other times. */
  play(index: number, time: number, frameDuration = 0): void {
    const piece = this.playing.edit()[index]
    if (!piece || this.isPlaying) return
    if (!this.isUnlocked && !this.isBlending) {
      this.back.video.play().catch(() => {}) // It is stopped at once.
      this.back.video.pause()
    }
    this.isUnlocked = true
    this.isPlaying = true
    if (!this.front.video.muted) this.tune()
    this.id = piece.id
    this.playing.onChange(true)
    const { video } = this.front
    const isShown = this.front.file === this.playing.fileOf(piece) && !video.ended && !video.seeking &&
      video.currentTime >= time - SAME && video.currentTime < Math.min(piece.to, time + frameDuration + SAME)
    if (isShown) {
      void this.start(this.front)
      const turn = this.turn
      if (this.isBlending) this.back.video.play().catch(() => { if (this.turn === turn) this.reset() })
    } else {
      this.reset()
      void this.goTo({ ...piece, from: time })
    }
    this.frame = requestAnimationFrame(this.follow)
  }

  pause(): void {
    if (!this.isPlaying) return
    this.isPlaying = false
    cancelAnimationFrame(this.frame)
    this.isWaiting = false
    this.turn++
    this.front.video.pause()
    this.reset()
    this.playing.onChange(false)
  }

  /** Has to be called when a click or a key makes the video louder or quieter while it plays. */
  tune(): void {
    this.gains.open([this.front.video, this.back.video]).catch(this.playing.onError)
  }

  close(): void {
    this.pause()
    this.turn++
    this.reset()
    this.prepared = null
    unload(this.front)
    unload(this.back)
  }

  private readonly follow = (): void => {
    if (!this.isPlaying) return
    this.frame = requestAnimationFrame(this.follow)
    if (this.isWaiting) return
    const edit = this.playing.edit()
    const plan = this.playing.plan()
    const number = partIndex(plan, this.id)
    const [part, next] = [plan[number], plan[number + 1]]
    if (!part) {
      // It was taken out.
      const at = indexOfId(edit, this.id)
      const kept = at < 0 ? null : nextKept(edit, at)
      return kept === null ? this.pause() : void this.goTo(edit[kept]!)
    }
    const { video } = this.front
    if (video.ended || video.currentTime >= part.to - SAME) return this.goOn(part, next)
    if (video.seeking) return
    const index = playingIndex(edit, part, video.currentTime)
    this.id = edit[index]!.id
    this.playing.onTime(index, video.currentTime)
    this.level(part, this.front)
    if (this.incomingSelected) {
      const previous = plan[number - 1]
      const since = video.currentTime - part.from
      if (previous && since < part.blend) {
        mixPictures(this.back, this.front, since / part.blend)
        this.gains.set(this.back.video, soundLevel(previous, this.back.video.currentTime - previous.from))
        return
      }
      this.reset()
    }
    if (next && !this.isBlending && !isSeamless(part, next)) void this.prepare(this.firstOf(next))
    this.blend(part, next)
  }

  private firstOf({ ids }: Planned): Piece {
    const edit = this.playing.edit()
    return edit[indexOfId(edit, ids[0]!)]!
  }

  /** Goes on with the next part when one is over. */
  private goOn(part: Planned, next: Planned | undefined): void {
    if (!next) return this.pause()
    if (!isSeamless(part, next) && !this.isBlending) return void this.goTo(this.firstOf(next))
    this.id = next.ids[0]!
    if (!this.isBlending) return
    this.swap()
    if (this.front.video.paused) void this.start(this.front)
  }

  /** Lets the next part come in over the end of this one. */
  private blend(part: Planned, next: Planned | undefined): void {
    const [{ video }, { video: over }] = [this.front, this.back]
    const since = next?.blend ? video.currentTime - (part.to - next.blend) : -1
    if (!next || since < 0) {
      if (this.isBlending) this.reset()
      return
    }
    if (!this.isBlending) {
      if (!this.prepared?.isDone) return
      this.isBlending = true
      over.play().catch(() => {}) // It is started again when it is the only one.
    }
    mixPictures(this.front, this.back, since / next.blend)
    this.gains.set(over, soundLevel(next, over.currentTime - next.from))
  }

  /** Shows and plays a part as bright and as loud as it is at this moment. */
  private level(part: Planned, { video }: Player): void {
    const time = video.currentTime - part.from
    // What the other part of a blend does to the picture is seen by how much there is of that one.
    const brightness = pictureLevel({ ...part, pictureIn: part.fadeIn, pictureOut: part.fadeOut }, time)
    video.style.filter = brightness < 1 ? `brightness(${brightness})` : ''
    this.gains.set(video, soundLevel(part, time))
  }

  /** Shows the player as it is, without what was coming in over it. */
  private reset(): void {
    if (this.isBlending) {
      this.back.video.pause()
      this.prepared = null
    }
    this.isBlending = this.incomingSelected = false
    for (const { video } of [this.front, this.back]) video.removeAttribute('style')
  }

  /** Goes on with a piece as soon as it is ready. */
  private async goTo(piece: Piece): Promise<void> {
    const turn = ++this.turn
    this.id = piece.id
    this.isWaiting = true
    this.front.video.pause()
    await this.prepare(piece)
    if (this.turn !== turn) return
    this.swap()
    await this.start(this.front)
  }

  private async start(player: Player): Promise<void> {
    const turn = ++this.turn
    this.isWaiting = true
    const plan = this.playing.plan()
    const part = plan[partIndex(plan, this.id)]
    if (part) this.level(part, player)
    try {
      await player.video.play()
    } catch (error) {
      if (this.turn !== turn) return // It was paused again at once.
      this.playing.onError(error)
      return this.pause()
    }
    if (this.turn === turn) this.isWaiting = false
  }

  /** Lets the hidden player wait at the beginning of a piece. */
  private prepare(piece: Piece): Promise<void> {
    const file = this.playing.fileOf(piece)
    const key = `${piece.id} ${piece.from}`
    if (this.prepared?.key === key) return this.prepared.isReady
    const { back } = this
    if (this.isBlending) this.reset()
    const isReady = load(back, file, piece.from).then(() => (this.prepared?.key === key ? seek(back, piece.from + INTO_PICTURE) : undefined))
    const prepared = { key, isReady, isDone: false }
    void isReady.then(() => { prepared.isDone = true })
    this.prepared = prepared
    return isReady
  }

  private swap(): void {
    ;[this.front, this.back] = [this.back, this.front]
    this.front.video.inert = false
    this.back.video.inert = true
    this.back.video.pause()
    this.prepared = null
    this.reset()
  }
}
