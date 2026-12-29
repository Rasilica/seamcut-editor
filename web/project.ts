import {planOf,partOf} from 'seamcut-timeline'
import { MAX_MARKS } from './precision.ts'
import {validStem} from './dual.ts'
import {validTone} from './tone.ts'
import { validGain } from './automation.ts'
import { validLinks } from './mix.ts'
import { activeSounds, checkStyle, checked } from 'seamcut/editor'
import { validate } from 'seamcut-compose'
import type { Kept } from './keep.ts'
import { durationOf } from './retime.ts'

export const MAX_PROJECT = 8 * 1024 * 1024

export function fileNames({ files, insets = [], background = [] }: Kept) {
  const names = new Map<string, Set<string>>()
  for (const { name, size, sample } of [...files, ...background, ...insets]) {
    const versions = names.get(name) ?? new Set<string>()
    versions.add(size + '/' + (sample ?? ''))
    names.set(name, versions)
  }
  return [...names].map(([name, versions]) => versions.size > 1 ? name + ' ×' + versions.size : name)
}

function requireValid(ok: boolean): asserts ok {
  if (!ok) throw new RangeError('Invalid project')
}

function interval(from: number, to: number) {
  requireValid(Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to > from && to <= 604800)
}

function checkIds(items: readonly {source: number; id: number}[], count: number) {
  const seen = new Set<number>()
  for (const { source, id } of items) {
    requireValid(Number.isInteger(source) && source >= 0 && source < count)
    requireValid(Number.isSafeInteger(id) && id >= 0 && id < Number.MAX_SAFE_INTEGER && !seen.has(id))
    seen.add(id)
  }
}

function validateProject({ files, edit, view, marks = [], words = [], background = [], insets = [] }: Kept) {
  requireValid(Array.isArray(files) && files.length > 0 && files.length <= 512)
  requireValid(Array.isArray(edit) && edit.length > 0 && edit.length <= 20000)
  requireValid(Array.isArray(marks) && marks.length <= MAX_MARKS)
  for (const [i, at] of marks.entries()) {
    requireValid(Number.isFinite(at) && at >= 0 && at <= Number.MAX_SAFE_INTEGER && (!i || at > marks[i - 1]!))
  }
  requireValid(Array.isArray(words) && words.length <= 50000)
  requireValid(Array.isArray(insets) && insets.length <= 128 && Array.isArray(background) && background.length <= 128)
  for (const file of [...files, ...background, ...insets]) {
    requireValid(typeof file.name === 'string' && !!file.name && file.name.length <= 1024 && !/[\/\\\x00]/.test(file.name))
    requireValid(file.sample === undefined || typeof file.sample === 'string' && /^[a-f0-9]{16}$/.test(file.sample))
    requireValid(Number.isSafeInteger(file.size) && file.size >= 0 && !Object.hasOwn(file, 'handle'))
  }
  const lengths = files.map(({ steps = [] }) => {
    requireValid(Array.isArray(steps) && steps.length <= 32)
    let limit = Infinity
    for (const step of steps) {
      interval(step.from, step.to)
      requireValid(step.to <= limit + .001)
      limit = durationOf(step)
    }
    return limit
  })
  checkIds(edit, files.length)
  checkIds(words, files.length)
  for (const { source, from, to, isRemoved, begin, end = 0, volume = 1 } of edit) {
    interval(from, to)
    requireValid(to <= lengths[source]! + .001 && typeof isRemoved === 'boolean')
    requireValid(Number.isFinite(volume) && volume >= 0 && volume <= 2 && Number.isFinite(end) && end >= 0)
    if (begin !== undefined) requireValid(['blend', 'black', 'sound'].includes(begin.kind) && Number.isFinite(begin.length) && begin.length >= 0)
  }
  for (const word of words) {
    interval(word.from, word.to)
    requireValid(typeof word.text === 'string' && (word.isTrack === undefined || typeof word.isTrack === 'boolean'))
    requireValid(word.file === undefined || Number.isSafeInteger(word.file) && word.file >= 0)
    checkStyle(word)
  }
  if (view !== undefined) checked(view)
  const plan=planOf(edit)
  const owners = new Set<number>()
  for (const audio of background) {
    requireValid(audio.stem===undefined || (validStem(audio.stem) && audio.mainId===undefined))
    requireValid(audio.skipped===undefined || (typeof audio.skipped==='boolean' && audio.stemId!==undefined))
    if(audio.stemId!==undefined){
      const owner=edit.find(p=>p.id===audio.stemId)
      requireValid(!!owner && !!audio.stem && audio.link===undefined && !!audio.skipped===owner.isRemoved)
      const part=partOf(plan,owner)
      requireValid((view?.speed??1)===1 && (audio.offset??0)===owner.from && audio.duration===owner.to-owner.from &&
        Math.abs(audio.at-(part ? part.at+(owner.from-part.from) : 0))<1e-7)
      const file=files[owner.source]!
      const step=file.steps?.at(-1)
      requireValid(file.name===audio.name && file.size===audio.size && file.sample===audio.sample &&
        step?.mode==='mix' && step.levels?.[0]===0 && step.levels[1]===0 && step.from===audio.stem.from && step.to===audio.stem.to)
    }
    requireValid(validGain(audio.gainKeys) && (audio.eq===undefined || validTone(audio.eq)))
    if (audio.mainId === undefined) continue
    const piece = edit.find(p => p.id === audio.mainId)
    requireValid(!!piece && !owners.has(piece.id) && audio.link === undefined && piece.volume === 0)
    const file = files[piece.source]!
    requireValid(audio.name === file.name && audio.size === file.size && audio.sample === file.sample)
    owners.add(piece.id)
  }
  requireValid(validLinks(insets, background))
  for (const { locked, off } of [...insets, ...background]) {
    requireValid((locked === undefined || typeof locked === 'boolean') && (off === undefined || typeof off === 'boolean'))
  }
  for (const layer of insets) validate(layer)
  activeSounds(background, Infinity)
}

/** Decode only project data. Local file access is never transferred by a project. */
export function parseProject(json: string): Kept {
  requireValid(json.length <= MAX_PROJECT)
  const envelope = JSON.parse(json, (key, value: unknown) => {
    requireValid(!['__proto__', 'constructor', 'prototype', 'handle'].includes(key))
    return value
  })
  requireValid(envelope?.format === 'seamcut' && envelope.version === 1 && !!envelope.project)
  const project: Kept = envelope.project
  validateProject(project)
  return project
}

export function encodeProject(project: Kept): string {
  const json = JSON.stringify({ format: 'seamcut', version: 1, project },
    (key, value: unknown) => key === 'handle' || key === 'lastModified' ? undefined : value)
  requireValid(new TextEncoder().encode(json).length <= MAX_PROJECT)
  parseProject(json)
  return json
}

export function fits(project: Kept, videos: readonly { length: number }[]): boolean {
  return videos.length === project.files.length && project.edit.every(({ source, to }) =>
    videos[source] !== undefined && to <= videos[source]!.length + .001)
}

// Validate local history without losing file handles or imposing the JSON import size limit.
export function validCopy<T extends Kept>(copy:T|undefined):T|undefined {
  if (!copy) return
  try {
    const strip = <F extends {handle?: FileSystemFileHandle|undefined}>({handle:_,...rest}:F) => rest
    const { files, background = [], insets = [] } = copy
    validateProject({ ...copy, files: files.map(strip), background: background.map(strip), insets: insets.map(strip) })
    return copy
  } catch (error) {
    console.warn('Invalid local edit history',error)
    return
  }
}

// The chooser uses the same order as restore: sources, sounds, then pictures.
export function retryMissing(copy:Kept, found:readonly boolean[]):Kept {
  const retry = <T extends {handle?: FileSystemFileHandle|undefined}>(items:readonly T[], offset:number) =>
    items.map((file,i)=>found[offset+i] ? file : {...file,handle:undefined})
  return {...copy,files:retry(copy.files,0),background:retry(copy.background??[],copy.files.length),
    insets:retry(copy.insets??[],copy.files.length+(copy.background?.length??0))}
}
