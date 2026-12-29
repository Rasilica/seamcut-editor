import test from 'node:test'
import assert from 'node:assert/strict'
import { bundle, unpack } from '../web/bundle.ts'
import { identify, sampleOf } from '../web/files.ts'

test('portable project preserves duplicate names and rejects damaged media', async () => {
  const files = await Promise.all(['abc','def'].map(data => identify(new File([data], '동영상.mp4'))))
  const project = {
    marks: [0, 1.25],
    files: files.map(file => ({ name:file.name, size:file.size, sample:sampleOf(file) })),
    edit: files.map((_,source) => ({source,id:source,from:0,to:1,isRemoved:false})),
  }
  const blob = bundle(project,files)
  const result = await unpack(blob)
  assert.deepEqual(result.project,project)
  assert.deepEqual(await Promise.all(result.media.map(file=>file.text())),['abc','def'])
  await assert.rejects(unpack(blob.slice(0,-1)))
  await assert.rejects(unpack(new Blob([blob,'x'])))
  await assert.rejects(unpack(new Blob([blob.slice(0,-1),'x'])))
  await assert.rejects(unpack(new Blob(['SC01ffffffff'])))
})

test('shared sources occupy one payload and reopen without duplication', async () => {
  const file = await identify(new File([new Uint8Array(8 * 1024 * 1024)], 'clip.mp4'))
  const files = [file,file,file]
  const project = {
    files: files.map(f => ({ name:f.name, size:f.size, sample:sampleOf(f) })),
    edit: files.map((_,source) => ({source,id:source,from:0,to:1,isRemoved:false})),
  }
  const blob = bundle(project,files)
  assert.ok(blob.size < file.size + 1024)
  const {media} = await unpack(blob)
  assert.equal(media.length,3)
  assert.equal(media[0],media[2])
  assert.equal(bundle(project,media).size,blob.size)
  const start = blob.size - file.size - 9
  for (const invalid of ['001000000','000fff000','00000z000']) {
    await assert.rejects(unpack(new Blob([blob.slice(0,start),invalid,blob.slice(start+9)])))
  }
  await assert.rejects(unpack(blob.slice(0,start+4)))
})
