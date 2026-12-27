import { active, changed, checked, isPlain, original, trackOf, type View } from 'seamcut/editor'
import { sourceTime } from './timing.ts'
import type { Inset } from 'seamcut-compose'
import { Regions } from './regions.ts'
import { Insets } from './insets.ts'
import { Framing } from './frame.ts'
import { BackgroundPanel, type Layer } from './background.ts'
import { assist } from './assist.ts'
import { CannotCut, canEncode } from 'seamcut'
import {
  add, alter, clock, cutAt, finishedTime, keptOf, lengthOf, List, move, nextKept, partOf, placeAt, planOf,
  put, redo, startOf, startWith, toggle, trim, undo, type Edit, type Piece, type Plan, type Side,
} from 'seamcut-timeline'
import { ask, chooseFiles, onDrop, type Chosen } from './files.ts'
import type { Picture } from './film.ts'
import { projects, offerToGoOn, onLeave } from './projects.ts'
import { fits } from './project.ts'
import { keep, restore, snapshot, type Kept } from './keep.ts'
import { Tracks, measureTracks } from './tracks.ts'
import { Lane } from './lane.ts'
import { foresee, UNKNOWN, whileCurrent } from './outcome.ts'
import { Overlay } from './overlay.ts'
import { chooseTarget, save, SaveFailed, tidy } from './save.ts'
import { Stage } from './stage.ts'
import { Strip } from './strip.ts'
import { isSubtitleFile, readSubtitles, videoFor } from './subtitles.ts'
import { texts, type Failure } from './text.ts'
import { Tune } from './tune.ts'
import { closeVideos, openVideo, type Video } from './video.ts'
import { Wave } from './wave.ts'
import { barsOf, erase, eraseFile, layersAt, moveWords, restyle, reword, stretchWords, withWords, wordsAt, wordsIn, write, writeFile, type AllWords, type Bar, type Words } from './words.ts'
import { shortcuts } from './keys.ts'
import { timeTools } from './time-tools.ts'
import { Write } from './write.ts'

const EXAMPLE = { url: new URL('example.mp4', import.meta.url), name: 'tears-of-steel.mp4', cuts: [14.375, 5.5], start: 3 }
const DIGITS = 2
/** Within one picture. */
const SAME = 0.0005
const ZOOM_STEP = 0.5
/** How long a new title is there, in seconds. */
const TITLE_LENGTH = 3

const { lang } = document.documentElement
const text = lang === 'ko' ? texts.ko : texts.en
const element = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E
const button = (id: string): HTMLButtonElement => element<HTMLButtonElement>(id)
const [playButton, saveButton, takeButton, writeButton] = [button('play'), button('save'), button('take'), button('write')]
const [undoButton, redoButton] = [button('undo'), button('redo')]
const moveButtons = { '-1': button('earlier'), 1: button('later') }
const [status, saving] = [element('status'), element('saving')]
const position = element<HTMLInputElement>('position')
const progress = element<HTMLProgressElement>('progress')
const fileInput = element<HTMLInputElement>('file')

interface Work {
  readonly edit: Edit
  readonly words: AllWords
  readonly insets: readonly Inset[]
  readonly background: readonly Layer[]
  readonly view: View
}

const redraw = (work: Work) => changed(work.view) || work.insets.length > 0
let videos: readonly Video[] = []
let work = startWith<Work>({ edit: [], words: [], background: [], insets: [], view: original })
let plan: Plan = []
let savedWork: Work | null = null
/** What was done the last time, or what is remembered by now. */
let kept: Work | null = null
/** Shown while an end is dragged. */
let trial: { edit: Edit; now: number } | null = null
/** Shown while words are dragged. */
let pulled: AllWords | null = null
/** Where words are at the same time, these are changed. */
let chosen: number | null = null
/** The picture that is shown while nothing is played. */
let seen = { source: 0, time: 0 }
let picture: Picture = { timestamp: 0, duration: 0 }
/** When the picture is shown, counted from the beginning of the first piece. */
let now = 0
/** What the new video will be like. */
let outcome = Promise.resolve(UNKNOWN)
let known = UNKNOWN
let targetName: string | null = null

const edit = (): Edit => work.now.edit
const words = (): AllWords => work.now.words
const here = (): number => placeAt(edit(), now).index
const videoOf = ({ source }: { source: number }): Video => videos[source]!
const isWorking = (): boolean => document.body.classList.contains('working')
const tell = (message: string): void => { status.textContent = message }
const describe = (error: unknown): void => tell(explain(error))

function explain(error: unknown): string {
  const [failure, detail]: [Failure, string] =
    error instanceof DOMException && error.name === 'DataCloneError' ? ['transfer', '']
    : error instanceof CannotCut ? [error.reason, error.codec ?? '']
    : error instanceof SaveFailed ? [error.answer.reason, error.answer.codec ?? error.answer.message]
    : ['unknown', error instanceof Error ? error.message : String(error)]
  if (failure === 'unknown') console.error(error)
  return text.failures[failure](detail)
}

const refresh = (): void => {
  if (!videos.length) return
  strip.refresh()
  drawWave()
}
const drawWave = (): void => {
  element('no-wave').hidden = !videos.some(video => video.loudness?.unavailable)
  if (trial) wave.draw(trial.edit, planOf(trial.edit), trial.now)
  else wave.draw(edit(), plan, now)
}

const wave = new Wave(element<HTMLCanvasElement>('wave'), piece => videoOf(piece).loudness, time => {
  stage.pause()
  void goTo(time)
})
const strip = new Strip({
  filmOf: videoOf,
  partOf: piece => partOf(plan, piece),
  tryEnd,
  setEnd: (index, side, time) => {
    trial = null
    if (time === null) return void goTo(now)
    setEnd(index, side, time).catch(describe)
  },
  nudgeEnd: (index, side, by, isFar) => void nudgeEnd(index, side, by, isFar).catch(describe),
  onShow: scale => {
    lane.show(barsOf(edit(), pulled ?? words()), scale)
    tracks.show(work.now, plan, scale)
  },
})
const list = new List(element('pieces'), {
  labelOf: index => {
    const { from, to, source } = edit()[index]!
    const name = videos.length > 1 ? videos[source]!.file.name : ''
    return { name, text: `${clock(from, DIGITS)} – ${clock(to, DIGITS)}`, label: text.piece(name, clock(from, DIGITS), clock(to, DIGITS)) }
  },
  toggle: index => change(toggle(edit(), index)),
  move: movePiece,
  point: (id, isPointed) => strip.point(id, isPointed),
})
function adjust(settings: Partial<Work>, key?: string): void {
  stage.pause()
  work = put(work, { ...work.now, ...settings }, key)
  settle(now)
}
const framing = new Framing((view, key) => adjust({ view: checked(view) }, key))
const controls = { tell, text: text.page, pause: () => stage.pause(), time: () => finishedTime(edit(), plan, now) / work.now.view.speed }
timeTools({
  ...controls, current: () => work.now, time: () => now, videos: () => videos, refresh,
  apply: (video, { edit, words, index }) => {
    videos = [...videos, video]
    work = put(work, { ...work.now, edit, words })
    settle(startOf(edit, index))
  },
})
const background = new BackgroundPanel({ ...controls, change: (background, key) => adjust({ background }, key) })
const stage = new Stage(element('players'), {
  edit,
  plan: () => plan,
  fileOf: piece => videoOf(piece).file,
  onTime: (index, time) => {
    const piece = edit()[index]!
    now = startOf(edit(), index) + Math.max(0, time - piece.from)
    showTime()
    const part = partOf(plan, piece)
    if (part) {
      const at = part.at + time - part.from
      overlay.show(layersAt(plan, words(), at))
      background.follow(at / work.now.view.speed)
      regions.follow(at / work.now.view.speed)
      insets.follow(at / work.now.view.speed)
    }
  },
  onChange: isPlaying => {
    playButton.textContent = isPlaying ? text.pause : text.play
    document.body.classList.toggle('playing', isPlaying)
    if (isPlaying) background.start()
    else { background.pause(); void goTo(now) }
  },
  onError: describe,
})
const overlay = new Overlay(element('picture'))
const regions = new Regions((view, key) => adjust({ view: checked(view) }, key))
const insets = new Insets({ ...controls, seek: t => goTo(sourceTime(edit(), plan, t * work.now.view.speed)), change: (insets, key) => adjust({ insets }, key) })
const tune = new Tune(text.tune, { alter: alterHere })
const tracks = new Tracks({ ...controls, change: adjust, seek: time => void goTo(time) })
const lane = new Lane<Bar>(element('lane'), {
  info: bar => bar.words,
  labelOf: ({ words, at, length }) => text.words.bar(words.text, clock(at, DIGITS), clock(at + length, DIGITS)),
  choose: goToWords,
  pull: (bar, side, time) => {
    stage.pause()
    pulled = side ? stretchWords(words(), bar, side, time) : moveWords(edit(), words(), bar, time)
    lane.show(barsOf(edit(), pulled))
  },
  letGo: isDone => {
    const next = pulled ?? words()
    pulled = null
    if (isDone && next !== words()) placeWords(next)
    else lane.show(barsOf(edit(), words()))
  },
  nudge: (bar, by, isFar) => {
    chosen = bar.words.id
    placeWords(moveWords(edit(), words(), bar, bar.at + by * (isFar ? 1 : videoOf(bar.words).pictureLength)), `${chosen} at`)
  },
  erase: bar => eraseWords(erase(words(), bar.words.id)),
  write: () => writing.focus(),
})
const writing = new Write({
  reword: change => changeHere(({ id }) => reword(words(), id, change), 'text'),
  restyle: change => {
    changeHere(({ id }) => restyle(words(), id, change))
    if (change.isTrack) tell(text.words.track)
  },
  last: seconds => changeHere(({ id, from }) => reword(words(), id, { to: from + seconds }), 'length'),
  erase: () => changeHere(({ id }) => erase(words(), id)),
  eraseFile: () => changeHere(({ id }) => eraseFile(words(), id)),
  leave: () => { if (chosen !== null) lane.focus(chosen) },
})

/** Opens the files one after the other. What cannot be opened is said, and the others are taken. */
async function openAll(chosen: readonly Chosen[], tellAll = tell): Promise<Video[]> {
  if (typeof VideoEncoder === 'undefined') return tellAll(text.failures.browser('')), []
  const problems: string[] = []
  const opened: Video[] = []
  for (const one of chosen) {
    tellAll(text.opening(one.file.name))
    const say = (problem: string) => problems.push(chosen.length > 1 ? `${one.file.name}: ${problem}` : problem)
    try {
      const video = await openVideo(one, refresh)
      if (video) opened.push(video)
      else say(text.failures.play(''))
    } catch (error) {
      say(explain(error))
    }
  }
  tellAll(problems.join(' '))
  return opened
}

function closeProject(): void {
  stage.close()
  closeVideos(videos)
  outcome = Promise.resolve(UNKNOWN)
  known = UNKNOWN
  videos = []
  wish = null
}

function begin(opened: readonly Video[], edit: Edit, words: AllWords = [], background: readonly Layer[] = [], view = original, insets: readonly Inset[] = []): void {
  closeProject()
  videos = opened
  now = 0
  work = startWith({ edit, words, background, view, insets })
  savedWork = null
  element('autosave-failed').hidden = true
  chosen = null
  trial = null
  showEdit()
  void goTo(0)
}

const append = (to: Edit, opened: readonly Video[], from: number): Edit =>
  opened.reduce((all, { length }, i) => add(all, from + i, length), to)

async function openChosen(chosen: readonly Chosen[]): Promise<void> {
  const opened = await openAll(chosen)
  if (!opened.length) return
  document.body.classList.add('working')
  begin(opened, append([], opened, 0))
}

async function addChosen(chosen: readonly Chosen[]): Promise<void> {
  const old = videos
  const opened = await openAll(chosen)
  if (!opened.length || videos !== old) return closeVideos(opened)
  videos = [...videos, ...opened]
  const end = lengthOf(edit())
  change(append(edit(), opened, old.length), end)
  if (!status.textContent) tell(text.added(opened.length))
}

async function goOn(last: Kept, trigger = button('go-on')): Promise<boolean> {
  const before = work.now
  const activeEdit = isWorking()
  if (!saving.hidden) return false
  const found = await restore(last, (names, retry) => {
    tell(text.chooseAgain([...new Set(names)]))
    if (retry) trigger.onclick = () => void goOn(retry, trigger).catch(describe)
  }, names => tell(text.notThese(names)))
  if (!found) return false
  await measureTracks(found)
  const opened = await openAll(found.chosen)
  if (!fits(last, opened) || !saving.hidden || (activeEdit || isWorking()) && work.now !== before) {
    closeVideos(opened)
    if (opened.length === last.files.length) tell(text.page.invalidProject!)
    return false
  }
  document.body.classList.add('working')
  begin(opened, last.edit, last.words, found.layers, checked(last.view ?? original), found.insets)
  return true
}

function remember(): void {
  if (!isWorking()) return
  const next = work.now
  const notice = element('autosave-failed')
  keep(snapshot(next, videos)).then(() => {
    if (work.now === next) { kept = next; notice.hidden = true }
  }, () => { if (work.now === next) notice.hidden = false })
}

interface Wish {
  readonly video: Video
  /** In the video. */
  readonly time: number
  /** The piece in which the picture is, unless it is only looked at. */
  readonly id: number | null
}
let wish: Wish | null = null
let looking: Promise<void> | null = null

function goTo(time: number): Promise<void> {
  const { index, time: inVideo } = placeAt(edit(), Math.max(0, time))
  const piece = edit()[index]
  // The picture that begins at the end of a piece is not in it any more.
  return piece ? look({ video: videoOf(piece), time: Math.max(piece.from, Math.min(piece.to - 2 * SAME, inVideo)), id: piece.id }) : Promise.resolve()
}

/** While one picture is being shown, only the last wish is remembered. */
function look(next: Wish): Promise<void> {
  wish = next
  return looking ??= showWanted().catch(describe).finally(() => { looking = null })
}

async function showWanted(): Promise<void> {
  while (wish) {
    const { video, time, id } = wish
    wish = null
    if (!videos.includes(video)) continue
    const found = await whileCurrent(video.single.at(time), () => videos.includes(video))
    if (!found || stage.isPlaying || !videos.includes(video)) continue
    if (id !== null) {
      const index = edit().findIndex(piece => piece.id === id)
      if (index < 0) continue
      picture = found
      now = startOf(edit(), index) + Math.max(0, found.timestamp - edit()[index]!.from)
      showTime()
    }
    // The middle of a picture, as browsers do not agree on which one is shown at the border of two.
    await stage.show(video.file, found.timestamp + found.duration / 2)
    if (!videos.includes(video)) continue
    seen = { source: videos.indexOf(video), time: found.timestamp }
    regions.follow(controls.time())
    insets.follow(controls.time())
    showWords()
  }
}

function showWords(): void {
  if (!stage.isPlaying) overlay.show([{ captions: wordsAt(words(), seen.source, seen.time), level: 1 }])
}

function step(by: -1 | 1): void {
  stage.pause()
  void goTo(by < 0 ? now - 2 * SAME : Math.min(lengthOf(edit()) - SAME, now + picture.duration))
}

function playOrPause(): void {
  if (stage.isPlaying) return stage.pause()
  const all = edit()
  const { index, time } = placeAt(all, now)
  const first = nextKept(all, 0)
  if (first === null) return
  const next = nextKept(all, index)
  const isAtEnd = next === null || (next === index && nextKept(all, index + 1) === null && time + picture.duration * 1.5 >= all[index]!.to)
  if (isAtEnd) stage.play(first, all[first]!.from)
  else stage.play(next, next === index ? time : all[next]!.from)
}

function showTime(): void {
  element('clock').textContent = clock(now, DIGITS)
  strip.showTime(now)
  tracks.follow()
  list.mark(here())
  showTools()
  drawWave()
}

/**
 * Makes a change, and goes to `time` if given. Otherwise the same picture stays, also when it is at
 * another time now. Changes with the same key are undone together.
 */
function change(next: Edit, time?: number, key: string | null = null): void {
  if (next === edit()) return
  const place = placeAt(edit(), now)
  const old = edit()[place.index]
  work = put(work, { ...work.now, edit: next }, key)
  settle(time ?? (old ? whereIs(next, old.id, old.source, place.time) : 0))
}

/** When a picture is shown after a change. */
function whereIs(next: Edit, id: number, source: number, time: number): number {
  const isIn = next.map(piece => piece.source === source && piece.from <= time + SAME && time < piece.to - SAME)
  const same = next.findIndex((piece, i) => isIn[i] && piece.id === id)
  const index = same < 0 ? isIn.indexOf(true) : same
  return index < 0 ? Math.min(now, lengthOf(next)) : startOf(next, index) + time - next[index]!.from
}

function settle(time: number): void {
  now = Math.max(0, Math.min(lengthOf(edit()), time))
  trial = null
  showEdit()
  if (!stage.isPlaying) void goTo(now)
  remember()
}

function travel(way: typeof undo): void {
  const next = way(work)
  if (next === work) return
  if (next.now.insets !== work.now.insets || next.now.background !== work.now.background || next.now.view !== work.now.view) stage.pause()
  const place = placeAt(edit(), now)
  const { id, source } = edit()[place.index]!
  work = next
  settle(whereIs(edit(), id, source, place.time))
}

/** Whether new pictures can be made for a video, so that it can be cut anywhere. */
async function isFreeToCut(video: Video): Promise<boolean> {
  const { target, converted, isFree } = await outcome
  return converted.includes(video) || (target ? isFree : canEncode(video.source))
}

/** The nearest time at which a video can be cut. */
async function placeToCut(video: Video, time: number): Promise<number> {
  if (time <= SAME) return 0
  if (time >= video.length - video.pictureLength / 2) return video.length
  const { timestamp } = await video.single.at(time)
  return (await isFreeToCut(video)) ? timestamp : trackOf(video.source).startNear(timestamp)
}

async function cutHere(): Promise<void> {
  const { index, time } = placeAt(edit(), now)
  const piece = edit()[index]
  const before = now
  if (!piece) return
  stage.pause()
  const video = videoOf(piece)
  const at = await placeToCut(video, time)
  const current = edit().findIndex(({ id }) => id === piece.id)
  if (!videos.includes(video) || current < 0) return
  const next = cutAt(edit(), current, at)
  if (next === edit()) return tell(text.noPlace)
  const isStillThere = Math.abs(now - before) < video.pictureLength
  change(next, isStillThere ? startOf(next, current + 1) : undefined)
  tell(text.cut(clock(at, DIGITS), next.length))
}

function takeOut(): void {
  const index = here()
  change(toggle(edit(), index))
  tell(text.taken(!!edit()[index]?.isRemoved))
}

function movePiece(index: number, to: number): void {
  const next = move(edit(), index, to)
  if (next === edit()) return
  change(next)
  tell(text.moved(to + 1, next.length))
}

function alterHere(difference: Parameters<typeof alter>[2], key?: string): void {
  const index = here()
  const next = alter(edit(), index, difference)
  change(next, undefined, key && `${next[index]?.id} ${key}`)
  stage.tune()
  const { begin, end } = difference
  tell(begin ? text.altered.begin : end ? text.altered.end : '')
}

const trimmed = (index: number, side: Side, time: number): Edit => {
  const { length, pictureLength } = videoOf(edit()[index]!)
  return trim(edit(), index, side, time, length, pictureLength)
}

/** The first or the last picture of a piece. */
const timeOfEnd = (of: Edit, index: number, side: Side): number => startOf(of, side === 'from' ? index : index + 1) - (side === 'from' ? 0 : 2 * SAME)

function tryEnd(index: number, side: Side, wanted: number): number {
  stage.pause()
  const next = trimmed(index, side, wanted)
  const piece = next[index]!
  trial = { edit: next, now: timeOfEnd(next, index, side) }
  void look({ video: videoOf(piece), time: side === 'from' ? piece.from : piece.to - 2 * SAME, id: null })
  element('clock').textContent = clock(trial.now, DIGITS)
  drawWave()
  return piece[side]
}

async function setEnd(index: number, side: Side, time: number, key?: string): Promise<void> {
  const before = edit()
  const at = await placeToCut(videoOf(before[index]!), time)
  if (edit() !== before) return
  const next = trimmed(index, side, at)
  if (next === before) return void goTo(now)
  change(next, timeOfEnd(next, index, side), key)
  tell(text.trimmed(clock(lengthOf(next.filter(piece => !piece.isRemoved)), DIGITS)))
}

async function nudgeEnd(index: number, side: Side, by: -1 | 1, isFar: boolean): Promise<void> {
  const piece = edit()[index]
  if (!piece) return
  stage.pause()
  const video = videoOf(piece)
  const key = `${piece.id} ${side}`
  if (isFar) return setEnd(index, side, piece[side] + by, key)
  if (await isFreeToCut(video)) return setEnd(index, side, piece[side] + (by < 0 ? -video.pictureLength / 2 : video.pictureLength * 1.25), key)
  return setEnd(index, side, await trackOf(video.source).startBeside(piece[side], by), key)
}

/** Those that can be changed now: the ones that were chosen, or the first ones at the needle. */
function wordsHere(): Words | null {
  const { index, time } = placeAt(edit(), now)
  const piece = edit()[index]
  if (!piece || piece.isRemoved) return null
  const all = wordsIn(words(), { source: piece.source, from: time, to: time + picture.duration })
  return all.find(({ id }) => id === chosen) ?? all[0] ?? null
}

function changeWords(next: AllWords, key: string | null = null): void {
  if (next === words()) return
  work = put(work, { ...work.now, words: next }, key)
  showEdit()
  showWords()
  remember()
}

function changeHere(change: (words: Words) => AllWords, key?: string): void {
  const here = wordsHere()
  if (!here) return
  chosen = here.id
  changeWords(change(here), key && `${here.id} ${key}`)
}

/** Goes to the first picture with these words, or to a later one. */
function goToWords({ words, at, length }: Bar, time: number): void {
  chosen = words.id
  stage.pause()
  void goTo(Math.min(at + length - 2 * SAME, Math.max(time, at + videoOf(words).pictureLength - 2 * SAME)))
}

/** Changes when words are there, and goes with them. */
function placeWords(next: AllWords, key?: string): void {
  chosen = next.find((one, i) => one !== words()[i])?.id ?? chosen
  changeWords(next, key)
  const bar = barsOf(edit(), words()).find(({ words }) => words.id === chosen)
  if (bar) goToWords(bar, bar.at)
}

function eraseWords(next: AllWords): void {
  changeWords(next)
  tell(text.words.erased)
}

async function writeHere(): Promise<void> {
  stage.pause()
  const piece = edit()[here()]
  if (!piece || piece.isRemoved) return
  const video = videoOf(piece)
  const { timestamp } = await video.single.at(placeAt(edit(), now).time)
  if (!videos.includes(video)) return
  const from = Math.max(piece.from, timestamp)
  const isTrack = !(await outcome).canDraw
  const next = write(words(), { source: piece.source, from, to: Math.min(video.length, from + TITLE_LENGTH), text: text.words.first, size: 'medium', isTrack })
  chosen = next.at(-1)!.id
  // What is written then is undone together with it.
  changeWords(next, `${chosen} text`)
  writing.focus()
  tell(isTrack ? text.words.track : text.words.added)
}

/** Puts the subtitles of files over the videos with the same names, or else over the one at the needle. */
async function addSubtitles(files: readonly File[]): Promise<void> {
  for (const file of files) {
    const named = videoFor(file.name, videos.map(({ file }) => file.name))
    const source = named < 0 ? edit()[here()]?.source : named
    const video = source === undefined ? undefined : videos[source]
    if (!video) return
    const found = (await readSubtitles(file, lang)).filter(({ from }) => from < video.length)
    const isTrack = !(await outcome).canDraw
    if (!videos.includes(video)) return
    if (!found.length) {
      tell(text.words.none(file.name))
      continue
    }
    placeWords(writeFile(words(), source!, found, isTrack))
    tell(text.words.read(found.length, video.file.name))
  }
}

function showEdit(): void {
  const pieces = edit()
  plan = planOf(pieces)
  strip.show(pieces, now)
  list.show(pieces, here())
  const isTaken = pieces.some(piece => piece.isRemoved)
  const isOne = pieces.length === 1
  element('pieces').hidden = isOne
  element('piece').hidden = isOne
  element('hint').textContent = isOne ? text.hint.start : pieces.length === 2 && videos.length === 1 && !isTaken ? text.hint.end : text.hint.pieces
  undoButton.disabled = !work.past.length
  redoButton.disabled = !work.future.length
  element('words').hidden = !words().length
  const parts = withWords(keptOf(pieces), words())
  const [first, last] = [parts[0], plan.at(-1)]
  const end = last ? (last.at + last.to - last.from) / work.now.view.speed : 0
  background.show(work.now.background, end)
  regions.show(work.now.view, end)
  insets.show(work.now.insets, end)
  element('view-note').hidden = !redraw(work.now)
  framing.show(work.now.view, videos.find(v => v.source === known.target) ?? videos[0]!)
  const isWhole = !redraw(work.now) && !active(work.now.view.audio) && !videos[first?.source ?? 0]?.origin && !work.now.background.length && parts.length === 1 && isPlain(first!) && first!.from === 0 && first!.to === videoOf(first!).length
  saveButton.disabled = isWhole || !last || !saving.hidden
  saveButton.textContent = text.save(clock(end))
  showTools()
  drawWave()
  outcome = foresee(videos, parts.map(part => ({ ...part, source: videoOf(part).source })))
  showOutcome(outcome).catch(describe)
}

function showTools(): void {
  const index = here()
  const piece = edit()[index]
  takeButton.textContent = piece?.isRemoved ? text.putBack : text.takeOut
  if (piece) showEffects(piece)
  writeButton.disabled = !piece || piece.isRemoved
  // While it plays, the fields would change all the time.
  if (!stage.isPlaying) {
    const found = wordsHere()
    lane.mark(found?.id ?? null)
    writing.show(found, known.canDraw)
  }
  moveButtons[-1].disabled = index === 0
  moveButtons[1].disabled = index >= edit().length - 1
}

function showEffects(piece: Piece): void {
  const { canDraw, fixedSound } = known
  const [isFirst, isLast] = [plan[0]?.ids[0] === piece.id, plan.at(-1)?.ids.at(-1) === piece.id]
  // Pictures do not change without their sound.
  element<HTMLFieldSetElement>('time-actions').disabled = !videoOf(piece).canRetime || piece.isRemoved
  tune.show({ piece, isFirst, isLast, canDraw: canDraw && !fixedSound, canTune: !fixedSound })
}

async function showOutcome(of: typeof outcome): Promise<void> {
  const [bound, converted, limits] = [element('bound'), element('converted'), element('limits')]
  const found = await whileCurrent(of, () => of === outcome)
  if (!found || of !== outcome) return
  known = found
  const { target, isFree, converted: others, canDraw, fixedSound, problem } = found
  bound.hidden = isFree
  const like = videos.find(({ source }) => source === target)
  framing.show(work.now.view, like ?? videos[0]!)
  button('add-inset').disabled = !canDraw || !plan.length
  if (!canDraw && redraw(work.now)) saveButton.disabled = true
  targetName = like?.file.name ?? null
  converted.hidden = !others.length && !problem
  converted.textContent = problem ? explain(problem) : others.length ? text.converted(others.map(({ file }) => file.name), like!.file.name) : ''
  limits.hidden = canDraw && !fixedSound
  limits.textContent = fixedSound ? text.limits.sound(fixedSound) : canDraw ? '' : text.limits.draw
  showTools()
}

async function saveVideo(): Promise<void> {
  const parts = withWords(keptOf(edit()), words())
  if (!parts.length) return
  const saved = work.now
  const name = videoOf(parts[0]!).file.name
  stage.pause()
  try {
    const to = await chooseTarget(name, redraw(saved) ? 'output.mp4' : targetName ?? name)
    if (!to) return
    tell('')
    progress.value = 0
    progress.labels[0]!.textContent = text.saving
    saving.hidden = false
    showEdit()
    const { isFree, converted } = await outcome
    const prepared = parts.some(part => videoOf(part).origin)
    const clips = parts.map(({ ids, source, ...part }) => ({ ...part, file: videos[source]!.file }))
    const isDrawn = parts.some(({ blend, fadeIn, fadeOut, captions }) => blend || fadeIn || fadeOut || captions?.length)
    const { done, stop } = save({ clips, insets: saved.insets, view: saved.view, background: saved.background, only: isFree ? undefined : 'copy', to }, part => { progress.value = part })
    button('stop').onclick = stop
    const result = await done
    if (result) savedWork = saved
    tell(!result ? text.stopped : prepared ? text.page.preparedSaved! :
      text.saved(result.copied, result.encoded, redraw(saved) || converted.length > 0 || isDrawn))
  } catch (error) {
    describe(error)
  } finally {
    saving.hidden = true
    showEdit()
    button('stop').onclick = null
  }
}

const isUnsaved = (): boolean => !saving.hidden || (isWorking() && work.past.length > 0 && work.now !== savedWork && kept !== work.now)

/** Lets a person choose files and says what goes wrong. */
const choose = (use: (chosen: Chosen[]) => Promise<void>) => () =>
  void chooseFiles(fileInput).then(chosen => (chosen.length ? use(chosen) : undefined)).catch(describe)
projects({
  ...controls, snapshot: () => snapshot(work.now, videos),
  load: async project => {
    if (!await goOn(project)) return false
    remember()
    return true
  },
})
for (const open of document.querySelectorAll<HTMLButtonElement>('.open')) open.onclick = choose(openChosen)
button('add').onclick = choose(chosen => (isWorking() ? addChosen(chosen) : openChosen(chosen)))
assist(button('quiet'), button('sync'), element('sync-file'), {
  edit, here, videoOf, change, tell, canCut: isFreeToCut, pause: () => stage.pause(),
  add: (source, found) => placeWords(writeFile(words(), source, found, !known.canDraw)),
})
button('subtitles').onclick = () => void ask(element<HTMLInputElement>('subtitle-file')).then(addSubtitles).catch(describe)
onDrop(takeDropped, describe)
async function takeDropped(dropped: readonly Chosen[]): Promise<void> {
  const found = dropped.filter(({ file }) => !isSubtitleFile(file))
  if (found.length) await (isWorking() ? addChosen : openChosen)(found)
  await addSubtitles(dropped.map(({ file }) => file).filter(isSubtitleFile))
}

onLeave(isUnsaved, refresh, () => {
  strip.show([], 0)
  closeProject()
})

element('screen').onclick = playButton.onclick = playOrPause
const sound = button('preview-sound')
sound.onclick = () => {
  const mute = sound.getAttribute('aria-pressed') === 'true'
  stage.mute(mute)
  background.mute(mute)
  if (!mute && stage.isPlaying) background.start()
  sound.setAttribute('aria-pressed', String(!mute))
  sound.textContent = text.page[mute ? 'soundOn' : 'soundOff']!
}
button('back').onclick = () => step(-1)
button('forward').onclick = () => step(1)
button('cut').onclick = () => void cutHere().catch(describe)
undoButton.onclick = () => travel(undo)
redoButton.onclick = () => travel(redo)
writeButton.onclick = () => void writeHere().catch(describe)
saveButton.onclick = () => void saveVideo()
takeButton.onclick = takeOut
for (const by of [-1, 1] as const) moveButtons[by].onclick = () => {
  const { activeElement } = document
  movePiece(here(), here() + by)
  // A button that can do nothing more loses the focus.
  if (activeElement === moveButtons[by] && moveButtons[by].disabled) moveButtons[by === 1 ? -1 : 1].focus()
}
position.oninput = () => {
  stage.pause()
  void goTo(Number(position.value))
}

button('fit').onclick = () => strip.fit()
shortcuts({
  pause: () => stage.pause(), jump: by => { stage.pause(); void goTo(Math.max(0, Math.min(lengthOf(edit()), now + by))) },
  toggle: takeOut, play: playOrPause, cut: () => void cutHere().catch(describe),
  zoom: by => strip.zoomBy(by * ZOOM_STEP), travel: forward => travel(forward ? redo : undo),
  move: by => { const index = list.focused() ?? here(); movePiece(index, index + by) },
  step: (by, seconds) => {
    if (!seconds) return step(by)
    stage.pause()
    void goTo(Math.min(lengthOf(edit()), now + by))
  },
})

new ResizeObserver(drawWave).observe(element('wave'))

async function openExample(): Promise<void> {
  const answer = await fetch(EXAMPLE.url)
  if (!answer.ok) throw new Error(`${EXAMPLE.url.pathname}: ${answer.status}`)
  const opened = await openAll([{ file: new File([await answer.blob()], EXAMPLE.name, { type: 'video/mp4' }) }], console.debug)
  if (isWorking() || !opened.length) return closeVideos(opened)
  begin(opened, toggle(EXAMPLE.cuts.reduce((all, time) => cutAt(all, 0, time), append([], opened, 0)), 1))
  await goTo(EXAMPLE.start)
}

tidy().catch(() => {}) // Private windows may have no storage to tidy, and nothing kept.
offerToGoOn(goOn, text.last, describe).catch(console.warn)
openExample().catch(console.error)
