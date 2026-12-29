import { roughCut } from './interchange.ts'
import { cutLine } from './transcript.ts'
import { bindFindWords } from './find-words.ts'
import { MAX_MARKS, adjacent, drawMarks, rippleTrim, toggleMark } from './precision.ts'
import { follow } from './follow.ts'
import { originals } from './stems.ts'
import { neutral } from './master.ts'
import { prepareVP9 } from './vp9.ts'
import { previewProxy } from './proxy.ts'
import {rollSlip} from './studio-tools.ts'
import {meters} from './meters.ts'
import { count } from './metrics.ts'
import { soundLevel, active, changed, checked, isPlain, original, trackOf } from 'seamcut/editor'
import { sourceTime, whereIs } from './timing.ts'
import type { Inset } from 'seamcut-compose'
import { Regions } from './regions.ts'
import { Insets } from './insets.ts'
import { exportResult, inspectClip, showAutosave, ripple, saving, startExport, status, tell } from './studio.ts'
import { Framing } from './frame.ts'
import { mainAudio } from './main-audio.ts'
import { dialogue } from './duck.ts'
import { BackgroundPanel, type Layer } from './background.ts'
import { splitFilm } from './board.ts'
import { bindAI } from './ai.ts'
import { assist } from './assist.ts'
import { CannotCut, canEncode } from 'seamcut'
import {
  add, alter, clock, cutAt, finishedTime, keptOf, lengthOf, List, move, nextKept, partOf, placeAt, planOf,
  put, redo, startOf, startWith, toggle, trim, undo, type Edit, type Piece, type Plan, type Side,
} from 'seamcut-timeline'
import { ask, onChoose, onDrop, type Chosen } from './files.ts'
import type { Picture } from './film.ts'
import { projects, offerToGoOn, onLeave } from './projects.ts'
import { encodeProject, fits } from './project.ts'
import { keep, projectMedia, restore, snapshot, type Kept, type Work } from './keep.ts'
import { validRows, syncPair, soloing, audible } from './mix.ts'
import { mixer } from './rack.ts'
import { Tracks, measureTracks } from './tracks.ts'
import { Lane } from './lane.ts'
import { foresee, UNKNOWN, whileCurrent } from './outcome.ts'
import { Overlay } from './overlay.ts'
import { download, prepareExport, save, SaveFailed, tidy } from './save.ts'
import { Stage } from './stage.ts'
import { Strip } from './strip.ts'
import { readSubtitles, subtitleSource } from './subtitles.ts'
import { texts, type Failure } from './text.ts'
import { Tune } from './tune.ts'
import { closeVideos, openVideo, type Video } from './video.ts'
import { Wave } from './wave.ts'
import { barsOf, erase, eraseFile, layersAt, moveWords, restyle, reword, stretchWords, withWords, wordsAt, wordsIn, write, writeFile, type AllWords, type Bar, type Words } from './words.ts'
import { cutCommands, shortcuts, type CutResult } from './keys.ts'
import { timeTools } from './time-tools.ts'
import { bindJump } from './jump.ts'
import { bindRange } from './range.ts'
import { navigation } from './seek.ts'
import { Write } from './write.ts'
const EXAMPLE = { url: new URL('example.mp4', import.meta.url), name: 'tears-of-steel.mp4', cuts: [14.375, 5.5], start: 3 }
const DIGITS = 2
const SAME = 0.0005 // Within one picture.
const ZOOM_STEP = 0.5
const TITLE_LENGTH = 3 // Seconds.
const { lang } = document.documentElement
const text = lang === 'ko' ? texts.ko : texts.en
const element = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E
const button = (id: string): HTMLButtonElement => element<HTMLButtonElement>(id)
const [playButton, saveButton, takeButton, writeButton] = [button('play'), button('save'), button('take'), button('write')]
const [undoButton, redoButton] = [button('undo'), button('redo')]
const moveButtons = { '-1': button('earlier'), 1: button('later') }
const stopButton = button('stop')
const position = element<HTMLInputElement>('position')
const fileInput = element<HTMLInputElement>('file')
const redraw = (work: Work) => changed(work.view) || work.insets.some(layer => !layer.off)
let videos: readonly Video[] = []
let work = startWith<Work>({ marks: [], edit: [], words: [], background: [], insets: [], view: original })
let plan: Plan = []
// Undo can revisit the same Work object while a different version is being committed.
let uncommitted: Promise<void> | undefined
/** Shown while an end is dragged. */
let trial: { edit: Edit; now: number } | null = null
/** Shown while words are dragged. */
let pulled: AllWords | null = null
/** Where words are at the same time, these are changed. */
let chosen: number | null = null
/** The picture that is shown while nothing is played. */
let seen: { source: number; time: number; at?: number | undefined } = { source: 0, time: 0 }
let picture: Picture = { timestamp: 0, duration: 0 }
/** When the picture is shown, counted from the beginning of the first piece. */
let now = 0
/** What the new video will be like. */
let outcome = Promise.resolve(UNKNOWN)
let known = UNKNOWN
let targetName: string | null = null
const edit = (): Edit => work.now.edit, words = (): AllWords => work.now.words
const here = (): number => placeAt(edit(), now).index
const videoOf = ({ source }: { source: number }): Video => videos[source]!
const isWorking = (): boolean => document.body.classList.contains('working')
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
function commitEdit(next:Work,key?:string|null,added:readonly Layer[]=[]){
  const before=work.now
  const layers=next.background
  const linked=layers.some(a=>a.stemId!==undefined)
  const synced=linked && next.view.speed!==1 ? null : follow(before.edit,next.edit,layers,added)
  if(!synced || (before.edit===next.edit && synced.some((a,i)=>a.stemId!==undefined &&
    (Math.abs(a.at-layers[i]!.at)>1e-7 || a.duration!==layers[i]!.duration || a.offset!==(layers[i]!.offset??0))))){
    settle(now)
    tell(document.documentElement.lang==='ko' ? '본편 연결 음성의 잠금·겹침·트랙 한도를 확인하세요. 별도 이동이나 배속 변경은 본편 연결을 해제하세요.'
      : 'Check linked audio locks, overlaps and track limits. Unlink before moving audio separately or changing speed.')
    return false
  }
  work=put(work,{...next,background:before.edit===next.edit ? layers : synced},key)
  return true
}

function adjust(settings: Partial<Work>, key?: string): void {
  stage.pause()
  const media = syncPair(work.now,settings)
  if (!validRows(media.insets) || !validRows(media.background)) {
    tell(document.documentElement.lang === 'ko' ? '같은 트랙의 클립과 겹칩니다.' : 'Clips on the same track cannot overlap.')
    settle(now)
    return
  }
  if(!commitEdit({ ...work.now, ...settings, ...media }, key)) return
  settle(now)
}
const framing = new Framing((view, key) => adjust({ view: checked(view) }, key), view => {
  if(!commitEdit({ ...work.now, view: checked(view) })) return
  settle(now)
})
const controls = { tell, text: text.page, current: () => work.now, pause: () => stage.pause(), time: () => finishedTime(edit(), plan, now) / work.now.view.speed }
timeTools({
  ...controls, time: () => now, videos: () => videos, refresh,
  start: index => finishedTime(edit(),plan,startOf(edit(),index)),
  apply: (video, { edit, words, index }, layers) => {
    const {view,background}=work.now
    const audio: typeof view.audio & {master?:typeof neutral} = {gate:false,normalize:false,duck:false,...view.audio}
    const protectedAudio={...audio,master:{...(audio.master??neutral),limiter:true}}
    if(!commitEdit({ ...work.now, edit, words, ...(layers.length && {
      background:[...background,...layers],view:{...view,audio:protectedAudio}
    }) },null,layers)) return false
    videos = [...videos,video]
    settle(startOf(edit, index))
    return true
  },
})
const background = new BackgroundPanel({ ...controls,
  detect: (layer,current) => dialogue(layer,plan,videoOf,work.now.view.speed,current),
  change: (background, key) => adjust({ background }, key) })
const stage = new Stage(element('players'), {
  edit,
  plan: () => plan,
  fileOf: piece => proxy.file(videoOf(piece)),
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
const proxy = previewProxy(() => videoOf(edit()[here()]!), () => stage.close(), () => void goTo(now), tell)
const overlay = new Overlay(element('picture'))
const regions = new Regions((view, key) => adjust({ view: checked(view) }, key))
const insets = new Insets({ ...controls, seek: t => goTo(sourceTime(edit(), plan, t * work.now.view.speed)), change: (insets, key) => adjust({ insets }, key) })
const tune = new Tune(text.tune, { alter: alterHere })
const levels=meters(background=>{
  work=put(work,{...work.now,background})
  settle(now)
})
for(const mode of ['roll','slip']) for(const dir of [-1,1]){
  const control=document.createElement('button')
  const ko=document.documentElement.lang==='ko'
  control.textContent=(mode==='roll'?(ko?'롤링':'Roll'):(ko?'슬립':'Slip'))+(dir<0?' −1f':' +1f')
  control.type='button'
  control.title=ko?'Shift 클릭으로 5프레임 조절':'Shift-click to adjust 5 frames'
  control.onclick=event=>{
    stage.pause()
    const i=here(), piece=edit()[i]!
    const {length,pictureLength}=videoOf(piece)
    const next=rollSlip(edit(),i,dir*pictureLength*(event.shiftKey?5:1),mode==='roll',length,pictureLength)
    const detached=work.now.background.some(a=>a.mainId!==undefined && [piece.id,mode==='roll'?edit()[i+1]?.id:null].includes(a.mainId))
    if(next===edit() || detached || !known.isFree) return tell(ko?'소스 여유와 분리된 음성, 정밀 편집 지원을 확인하세요.':'Check handles, detached audio and precise editing support.')
    change(next,now)
    if(edit()===next){
      const range=(p:typeof piece)=>clock(p.from,3)+' – '+clock(p.to,3)
      tell(control.textContent!.split(' ')[0]+' '+range(piece)+' → '+range(next[i]!))
    }
  }
  element('track-tools').append(control)
}
const mixerPanel=element('meters').closest('details')!
function showLevels(){
  if(!mixerPanel.open) return
  const time=controls.time()
  levels.follow(time,()=>{
    const at=time*work.now.view.speed
    let level=0
    for(const part of plan){
      if(part.at>at) break
      const elapsed=at-part.at
      if(elapsed<part.to-part.from)
        level+=(videoOf(part).loudness?.at(part.from+elapsed)??0)*soundLevel(part,elapsed)
    }
    return level
  })
}
mixerPanel.addEventListener('toggle',showLevels)
const rack = mixer({ ...controls, change: adjust })
const tracks = new Tracks({
  ...controls, change: adjust, seek: time => void goTo(time),
  move: movePiece, limit: (index, side, time) => trimmed(index, side, time),
  trim: (index, side, time) => void setEnd(index, side, time).catch(describe),
})
const lane = new Lane<Bar>(element('lane'), {
  needle: () => now, info: bar => bar.words,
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
  write: async bar => {
    const target = document.activeElement
    if (stage.isPlaying || wordsHere()?.id !== bar.words.id) await goToWords(bar, bar.at)
    if (target !== document.activeElement || stage.isPlaying || wordsHere()?.id !== bar.words.id) return
    chosen = bar.words.id
    writing.focus()
  },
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
      const video = await openVideo(one, refresh).catch(async error => {
        if (!(error instanceof CannotCut) || error.codec !== 'vp9') throw error
        const prepared = await prepareVP9(one, tellAll)
        if (!prepared) return undefined
        return openVideo(prepared, refresh)
      })
      if (video === undefined) continue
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
  proxy.clear()
  closeVideos(videos)
  outcome = Promise.resolve(UNKNOWN)
  known = UNKNOWN
  videos = []
  cancelSeeks()
}

function begin(opened: readonly Video[], edit: Edit, words: AllWords = [], background: readonly Layer[] = [], view = original, insets: readonly Inset[] = [], marks: number[] = []): void {
  closeProject()
  videos = opened
  now = 0
  rack.reset()
  tracks.reset()
  work = startWith({ edit, words, background, view, insets, marks })
  uncommitted = undefined
  showAutosave()
  chosen = null
  trial = null
  const first = edit[0]
  seen = { source: first?.source ?? 0, time: first?.from ?? 0, at: first?.isRemoved ? undefined : 0 }
  showEdit()
  showWords()
  void goTo(0)
}

const append = (to: Edit, opened: readonly Video[], from: number): Edit =>
  opened.reduce((all, { length }, i) => add(all, from + i, length), to)

async function addChosen(chosen: readonly Chosen[], mode: 'add' | 'replace' | 'studio' = 'add', times?:number[]): Promise<void> {
  const old = videos, active = isWorking(), before = work.now
  const opened = await openAll(chosen)
  const conflict = (!active || mode === 'replace') && (!saving.hidden || active && work.now !== before)
  if (!opened.length || conflict || (active && videos !== old) || active !== isWorking()) {
    if (opened.length && conflict) tell(text.page.keptEdit!)
    closeVideos(opened)
    if (mode === 'studio') throw Error('Cannot import Studio movie')
    return
  }
  const next = active && mode !== 'replace' ? append(edit(), opened, old.length) : append([], opened, 0)
  const result = mode === 'studio' ? splitFilm(next,times) : next
  if (!active || mode === 'replace') {
    if (!mayReplace()) return closeVideos(opened)
    document.body.classList.add('working')
    return begin(opened, result)
  }
  videos = [...videos, ...opened]
  change(result, lengthOf(edit()))
  if (!status.textContent) tell(text.added(opened.length))
}

async function goOn(last: Kept, trigger = button('go-on'), media?: File[]): Promise<boolean> {
  const before = work.now
  const activeEdit = isWorking()
  if (!saving.hidden) return false
  const found = await restore(last, (names, retry) => {
    tell(text.chooseAgain([...new Set(names)]))
    if (retry) trigger.onclick = () => void goOn(retry, trigger).catch(describe)
  }, (names, ambiguous) => tell(ambiguous ? text.page.ambiguousSource! : text.notThese(names)), tell, media)
  if (!found) return false
  const tooShort = await measureTracks(found)
  if (tooShort !== undefined) return tell(text.trackTooShort(tooShort)), false
  const opened = await openAll(found.chosen)
  if (!fits(last, opened) || !saving.hidden || (activeEdit || isWorking()) && work.now !== before) {
    closeVideos(opened)
    if (opened.length === last.files.length) tell(text.page.invalidProject!)
    return false
  }
  if (!mayReplace()) return closeVideos(opened), false
  document.body.classList.add('working')
  begin(opened, last.edit, last.words, found.layers, checked(last.view ?? original), found.insets, last.marks)
  return true
}

button('retry-save').onclick = () => {
  if (uncommitted) remember()
}
function remember(): void {
  button('retry-save').disabled = true
  if (!isWorking()) return
  element('save-state').textContent = text.page.keeping!
  const request = keep(snapshot(work.now, videos))
  uncommitted = request
  request.then(() => {
    if (uncommitted !== request) return
    uncommitted = undefined
    showAutosave(text.page.kept!)
  }, () => { if (uncommitted === request) { button('retry-save').disabled = false; showAutosave(text.page.keepFailed!, true) } })
}

interface Wish {
  readonly video: Video
  /** In the video. */
  readonly time: number
  /** The piece in which the picture is, unless it is only looked at. */
  readonly id: number | null
}
const { look, relative, ready, afterCommands, cancel: cancelSeeks } = navigation<Wish>(locate, describe)

function targetAt(time: number): Wish | undefined {
  const { index, time: inVideo } = placeAt(edit(), Math.max(0, time))
  const piece = edit()[index]
  // The picture that begins at the end of a piece is not in it any more.
  if (piece) return { video: videoOf(piece), time: Math.max(piece.from, Math.min(piece.to - 2 * SAME, inVideo)), id: piece.id }
}

function goTo(time: number): Promise<void> {
  const target = targetAt(time)
  return target ? look(target) : Promise.resolve()
}

async function locate({ video, time, id }: Wish, current: () => boolean) {
  if (!videos.includes(video)) return
  const found = await whileCurrent(video.single.at(time), () => current() && videos.includes(video))
  if (!found || stage.isPlaying || !current() || !videos.includes(video)) return
  if (id !== null) {
    const index = edit().findIndex(piece => piece.id === id)
    if (index < 0) return
    picture = found
    now = startOf(edit(), index) + Math.max(0, found.timestamp - edit()[index]!.from)
    showTime()
  }
  return async () => {
    // The middle of a picture, as browsers do not agree on which one is shown at the border of two.
    const at = await stage.show(proxy.file(video), found.timestamp + found.duration / 2, { id, timestamp: found.timestamp })
    if (stage.isPlaying || !videos.includes(video)) return
    seen = { source: videos.indexOf(video), time: found.timestamp, at }
    regions.follow(controls.time())
    insets.follow(controls.time())
    showWords()
  }
}

function showWords(): void {
  if (!stage.isPlaying) overlay.show(seen.at === undefined
    ? [{ captions: wordsAt(words(), seen.source, seen.time), level: 1 }]
    : layersAt(plan, words(), seen.at))
}

function step(by: -1 | 1): void {
  stage.pause()
  void relative(() => targetAt(by < 0 ? now - 2 * SAME : now + picture.duration))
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
  else if (next === index) stage.play(index, time, picture.duration)
  else stage.play(next, all[next]!.from)
}

function showTime(): void {
  element('clock').textContent = clock(now, DIGITS)
  strip.showTime(now)
  tracks.follow()
  showLevels()
  const changedClip = list.mark(here())
  if (changedClip || !stage.isPlaying) showTools()
  drawWave()
}

/** Keep the same picture unless given a time. Changes with the same key undo together. */
function change(next: Edit, time?: number, key: string | null = null): void {
  if (next === edit()) return
  const place = placeAt(edit(), now)
  const old = edit()[place.index]
  if(!commitEdit({ ...work.now, edit: next }, key)) return
  settle(time ?? (old ? whereIs(next, old.id, old.source, place.time, now) : 0))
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
  settle(whereIs(edit(), id, source, place.time, now))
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

const cuts = cutCommands(cutHere, describe, () => [edit(), now])
const requestCut = () => { tell(''); ready(cuts.requestCut) }
const afterCut = (command: () => void) => () => ready(cuts.afterCut(command))
const afterEdit = (command: () => void, scope: 'history' | 'save' = 'history') => () => afterCommands(cuts.afterCut(command, scope))
const takeOut = afterCut(toggleHere), goBack = afterEdit(() => travel(undo)), goForward = afterEdit(() => travel(redo))
async function cutHere(side?: Side): Promise<CutResult | void> {
  const { index, time } = placeAt(edit(), now)
  const piece = edit()[index]
  const before = now
  if (!piece) return
  stage.pause()
  const video = videoOf(piece)
  const at = await placeToCut(video, time)
  const current = edit().findIndex(({ id }) => id === piece.id)
  if (!videos.includes(video) || current < 0) return
  if (side) {
    if (now !== before || edit()[current] !== piece) return
    const shortened = rippleTrim(edit(), current, at, side)
    if (shortened === edit()) return tell(text.noPlace), 'unchanged'
    change(shortened, timeOfEnd(shortened, current, side))
    if (edit() !== shortened) return
    tell(text.trimmed(clock(lengthOf(shortened.filter(p => !p.isRemoved)), DIGITS)))
    return 'moved'
  }
  const next = cutAt(edit(), current, at)
  if (next === edit()) return tell(text.noPlace), 'unchanged'
  const isStillThere = Math.abs(now - before) < video.pictureLength
  change(next, isStillThere ? startOf(next, current + 1) : undefined)
  tell(text.cut(clock(at, DIGITS), next.length))
  return isStillThere && here() === current + 1 ? 'here' : 'moved'
}

function toggleHere(): void {
  const index = here()
  change(toggle(edit(), index))
  tell(text.taken(!!edit()[index]?.isRemoved))
}

function movePiece(index: number, to: number): void {
  const next = move(edit(), index, to)
  if (next === edit()) return
  change(next)
  if (edit() === next) tell(text.moved(to + 1, next.length))
}

function alterHere(difference: Parameters<typeof alter>[2], key?: string): void {
  const index = here()
  const next = alter(edit(), index, difference)
  change(next, undefined, key && `${next[index]?.id} ${key}`)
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
  if (edit() === next) tell(text.trimmed(clock(lengthOf(next.filter(piece => !piece.isRemoved)), DIGITS)))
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
function goToWords({ words, at, length }: Bar, time: number): Promise<void> {
  chosen = words.id
  stage.pause()
  return goTo(Math.min(at + length - 2 * SAME, Math.max(time, at + videoOf(words).pictureLength - 2 * SAME)))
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
  const before = work.now, video = videoOf(piece)
  const { timestamp } = await video.single.at(placeAt(edit(), now).time)
  const isTrack = !(await outcome).canDraw
  if (before !== work.now || !videos.includes(video)) return tell(text.page.timelineChanged!)
  const from = Math.max(piece.from, timestamp)
  const next = write(words(), { source: piece.source, from, to: Math.min(video.length, from + TITLE_LENGTH), text: text.words.first, size: 'medium', isTrack })
  chosen = next.at(-1)!.id
  // What is written then is undone together with it.
  changeWords(next, `${chosen} text`)
  writing.focus()
  tell(isTrack ? text.words.track : text.words.added)
}

async function addSubtitles(files: readonly File[], incoming: readonly File[] = []): Promise<void> {
  const opened = videos.map(video => video.file)
  const notices = incoming.some(file => !opened.includes(file)) ? [status.textContent] : []
  for (const file of files) {
    const source = subtitleSource(file.name, opened, edit()[here()]?.source, incoming)
    const video = videos[source]
    if (!video) {
      notices.push(text.words.unmatched(file.name))
      continue
    }
    const before = work.now
    const found = (await readSubtitles(file, lang)).filter(({ from }) => from < video.length)
    const isTrack = !(await outcome).canDraw
    if (before !== work.now || !videos.includes(video)) return tell(text.page.timelineChanged!)
    if (found.length) placeWords(writeFile(words(), source, found, isTrack))
    notices.push(found.length ? text.words.read(found.length, video.file.name) : text.words.none(file.name))
  }
  if (notices.length) tell(notices.join(' '))
}

for (const format of ['premiere','finalcut'] as const) {
  button(format).onclick = afterEdit(() => {
    if (work.now.view.speed !== 1) return tell(text.page.cutLimits!)
    try {
      const xml = roughCut(edit(), videos, format)
      download(format==='premiere'?'Seamcut.xml':'Seamcut.fcpxml', new Blob([xml], {type:'application/xml'}))
    } catch (error) {
      console.warn(error)
      tell(text.page.cutLimits!)
    }
  }, 'save')
}

button('cut-line').onclick = afterCut(() => {
  const cue = wordsHere()
  if (!cue) return
  stage.pause()
  const state = work.now, at = now
  void isFreeToCut(videoOf(cue)).then(ok => {
    if (state !== work.now || now !== at || wordsHere() !== cue) return
    const next = ok ? cutLine(edit(), words(), cue, at) : edit()
    if (next === edit()) return tell(text.noPlace)
    change(next, at)
  }).catch(describe)
})

const refreshSearch = bindFindWords(() => barsOf(edit(), words()), words, bar => goToWords(bar, bar.at),
  next => {
    encodeProject(snapshot({ ...work.now, words: next }, videos))
    stage.pause()
    changeWords(next)
  }, text.page)

function showEdit(): void {
  refreshSearch()
  const pieces = edit()
  plan = planOf(pieces)
  syncRange()
  drawMarks(work.now.marks, pieces)
  strip.show(pieces, now)
  list.show(pieces, here())
  if (!isWorking()) {
    const removed = pieces.filter(piece => piece.isRemoved).length
    const step = removed > 1 ? 'practiceSave' : pieces.length > EXAMPLE.cuts.length + 1 ? 'practiceCut' : 'firstSteps'
    element('practice').textContent = text.page[step]!
  }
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
  stage.mute(soloing(work.now.background) || sound.getAttribute('aria-pressed') !== 'true')
  background.show(work.now.background, end)
  rack.show(work.now)
  levels.show(work.now.background)
  showLevels()
  regions.show(work.now.view, end)
  insets.show(work.now.insets, end)
  element('view-note').hidden = !redraw(work.now)
  framing.show(work.now.view, videos.find(v => v.source === known.target) ?? videos[0]!)
  const isWhole = !redraw(work.now) && !active(work.now.view.audio) && !videos[first?.source ?? 0]?.origin && !work.now.background.some(layer => !layer.off) && parts.length === 1 && isPlain(first!) && first!.from === 0 && first!.to === videoOf(first!).length
  saveButton.disabled = isWhole || !last || !saving.hidden
  saveButton.textContent = text.save(clock(end))
  showTools()
  drawWave()
  outcome = foresee(videos, parts.map(part => ({ ...part, source: videoOf(part).source })))
  element('export-plan').textContent = ''
  showOutcome(outcome, parts.some(p => p.blend || p.fadeIn || p.fadeOut || p.captions?.length)).catch(describe)
}

function showTools(): void {
  const index = here()
  const piece = edit()[index]
  takeButton.textContent = piece?.isRemoved ? text.putBack : text.takeOut
  inspectClip(index, piece && videoOf(piece).file.name, text.page.clipLabel!)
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
  const detached = mainAudio(work.now, here(), videoOf, plan, !!fixedSound, adjust, tell)
  element<HTMLFieldSetElement>('time-actions').disabled = detached || !videoOf(piece).canRetime || piece.isRemoved
  tune.show({ piece, isFirst, isLast, canDraw: canDraw && !fixedSound, canTune: !fixedSound, detached })
}

async function showOutcome(of: typeof outcome, effects: boolean): Promise<void> {
  const [bound, converted, limits] = [element('bound'), element('converted'), element('limits')]
  const found = await whileCurrent(of, () => of === outcome)
  if (!found || of !== outcome) return
  known = found
  const { target, isFree, converted: others, canDraw, fixedSound, problem } = found
  const ko = lang === 'ko'
  const mode = redraw(work.now) ? (ko ? '화면 변형·레이어로 전체 영상 재인코딩' : 'Full video re-encode for transforms or overlays')
    : others.length || effects ? (ko ? '효과 또는 형식 변환 구간 재인코딩' : 'Re-encode effects or converted clips')
    : isFree ? (ko ? '원본 프레임 복사 우선 · 경계는 재인코딩 가능' : 'Prefer original frames · cut edges may be re-encoded')
    : (ko ? '키프레임 단위로 복사' : 'Keyframe copy only')
  if (plan.length && !problem && (canDraw || !redraw(work.now))) {
    element('export-plan').textContent = (ko ? '내보내기 예상 · ' : 'Expected export · ') + mode
  }
  bound.hidden = isFree
  const like = videos.find(({ source }) => source === target)
  framing.show(work.now.view, like ?? videos[0]!)
  insets.allow(canDraw && plan.length > 0)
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
  const saved = work.now, sources = videos
  const name = sources[parts[0]!.source]!.file.name
  stage.pause()
  try {
    const progress = startExport(text.saving, saveButton, stopButton)
    const target = await prepareExport(name, redraw(saved) ? 'output.mp4' : targetName ?? name,
      outcome, stopButton, [...sources, ...saved.insets, ...saved.background.map(a=>originals.get(a.file)?.source??a)])
    if (target === 'source') return exportResult(text.page.sourceTarget!)
    if (!target) return exportResult(target === null ? text.stopped : '')
    const { isFree, converted, to } = target
    const prepared = parts.some(part => sources[part.source]!.origin)
    const solo = soloing(saved.background)
    const clips = parts.map(({ ids, source, ...part }) => ({ ...part, ...(solo && { volume: 0 }), file: sources[source]!.file }))
    const isDrawn = parts.some(({ blend, fadeIn, fadeOut, captions }) => blend || fadeIn || fadeOut || captions?.length)
    const { done, stop } = save({ clips, insets: saved.insets.filter(layer => !layer.off), view: saved.view, background: audible(saved.background), only: isFree ? undefined : 'copy', to }, part => { progress.value = part })
    stopButton.onclick = stop
    const result = await done
    if (result) count('export')
    exportResult(!result ? text.stopped : prepared ? text.page.preparedSaved! :
      text.saved(result.copied, result.encoded, redraw(saved) || converted.length > 0 || isDrawn))
  } catch (error) {
    exportResult(explain(error))
  } finally {
    const returnFocus = document.activeElement === stopButton
    saving.hidden = true
    showEdit()
    stopButton.onclick = null
    if (returnFocus) saveButton.focus({ preventScroll: true })
  }
}

const needsAutosave = () => isWorking() && !!uncommitted && (work.past.length > 0 || work.future.length > 0)
const mayReplace = () => !needsAutosave() || window.confirm(text.page.replaceUnsaved!)
const currentProject = () => isWorking() ? work.now : null
const choose = onChoose(fileInput, currentProject, () => tell(text.page.keptEdit!), describe)
projects({
  ...controls, afterEdit: command => afterEdit(command, 'save'), snapshot: () => snapshot(work.now, videos),
  media: () => projectMedia(work.now, videos),
  load: async (project, media) => {
    if (!await goOn(project, undefined, media)) return false
    remember()
    return true
  },
})
for (const open of document.querySelectorAll<HTMLButtonElement>('.open')) open.onclick = choose(chosen => addChosen(chosen, 'replace'))
button('add').onclick = choose(addChosen)
bindAI({ adjust, insertFilm: (file,times) => addChosen([{ file }], 'studio',times), here, videoOf, canCut: isFreeToCut, current: () => work.now, pause: () => stage.pause(),
  apply: (edit, source, cues, portrait, at) => {
    if(!commitEdit({ ...work.now, edit, words: cues.length ? writeFile(words(), source, cues, !known.canDraw) : words(),
      view: portrait ? checked({ ...work.now.view, ratio: 'portrait' }) : work.now.view })) return
    settle(at)
  },
})
assist(button('quiet'), button('sync'), element('sync-file'), {
  edit, here, videoOf, change, tell, canCut: isFreeToCut, pause: () => stage.pause(),
  add: (source, found) => placeWords(writeFile(words(), source, found, !known.canDraw)),
})
button('subtitles').onclick = () => void ask(element<HTMLInputElement>('subtitle-file')).then(addSubtitles).catch(describe)
onDrop({ current: currentProject, add: addChosen, captions: addSubtitles, describe, stale: () => tell(text.page.timelineChanged!) })

onLeave(() => !saving.hidden || needsAutosave(), refresh, () => { strip.show([], 0); closeProject() })

element('screen').onclick = playButton.onclick = playOrPause
const sound = button('preview-sound')
sound.onclick = () => {
  const mute = sound.getAttribute('aria-pressed') === 'true'
  stage.mute(mute || soloing(work.now.background))
  background.mute(mute)
  if (!mute && stage.isPlaying) background.start()
  sound.setAttribute('aria-pressed', String(!mute))
  sound.textContent = text.page[mute ? 'soundOn' : 'soundOff']!
}
button('back').onclick = () => step(-1)
button('forward').onclick = () => step(1)
button('cut').onclick = requestCut
undoButton.onclick = goBack
redoButton.onclick = goForward
writeButton.onclick = () => void writeHere().catch(describe)
saveButton.onclick = afterEdit(() => { if (!saveButton.disabled) void saveVideo() }, 'save')
takeButton.onclick = takeOut
button('ripple').onclick = afterCut(() => ripple(edit(), here(), change, controls.pause))
for (const by of [-1, 1] as const) moveButtons[by].onclick = () => {
  const { activeElement } = document
  movePiece(here(), here() + by)
  // A button that can do nothing more loses the focus.
  if (activeElement === moveButtons[by] && moveButtons[by].disabled) moveButtons[by === 1 ? -1 : 1].focus()
}
position.oninput = () => { stage.pause(); void goTo(Number(position.value)) }
const syncRange = bindRange({ ...controls, edit, ready, now: () => now, videoOf, placeToCut, change, describe })
bindJump({ ...controls, plan: () => plan, now: () => now, seek: goTo })

button('fit').onclick = () => strip.fit()
shortcuts({
  precision(key) {
    stage.pause()
    if (key === 'q' || key === 'w') return ready(() => cuts.requestCut(key === 'q' ? 'from' : 'to'))
    if (key === 'm') return ready(() => {
      if (!edit().length) return
      const marks = toggleMark(work.now.marks, now)
      if (marks.length > MAX_MARKS) return tell(text.page.markCount! + MAX_MARKS + ' / ' + MAX_MARKS)
      work = put(work, { ...work.now, marks })
      showEdit()
      remember()
      tell(text.page.markCount! + marks.length)
    })
    void relative(() => {
      const pieces = edit()
      const points = key.startsWith('arrow') ? pieces.map((_, i) => startOf(pieces, i)) : work.now.marks.filter(at => at < lengthOf(pieces))
      const at = adjacent(points, now, key === '[' || key === 'arrowup' ? -1 : 1)
      return targetAt(at ?? now)
    })
  },
  pause: () => stage.pause(), jump: by => { stage.pause(); if (Number.isFinite(by)) void relative(() => targetAt(now + by)); else void goTo(by) },
  ripple: () => button('ripple').click(), toggle: takeOut, play: playOrPause, cut: requestCut,
  zoom: by => strip.zoomBy(by * ZOOM_STEP), travel: forward => forward ? goForward() : goBack(),
  selectClip: () => { stage.pause(); void goTo(startOf(edit(), list.focused() ?? here())) },
  move: by => { const index = list.focused() ?? here(); movePiece(index, index + by) },
  step: (by, seconds) => {
    if (!seconds) return step(by)
    stage.pause()
    void relative(() => targetAt(now + by))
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
  button('try-cut').disabled = false
  button('try-cut').onclick = () => {
    if (isWorking()) return
    element("position").focus()
    requestCut()
  }
}

tidy().catch(() => {}) // Private windows may have no storage to tidy, and nothing kept.
offerToGoOn(goOn, text.last, describe).catch(console.warn)
count('open')
openExample().catch(console.error)
