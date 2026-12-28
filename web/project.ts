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

function validateProject({ files, edit, view, words = [], background = [], insets = [] }: Kept) {
  requireValid(Array.isArray(files) && files.length > 0 && files.length <= 512)
  requireValid(Array.isArray(edit) && edit.length > 0 && edit.length <= 20000)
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
