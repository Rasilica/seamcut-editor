import test from 'node:test'
import assert from 'node:assert/strict'
import {trimPictures} from '../web/thumbnail-cache.ts'

test('thumbnail budget evicts offscreen canvases, keeping visible ones',()=>{
 const cache=new Map(Array.from({length:600},(_,i)=>[String(i),{width:308,height:128}]))
 const evicted=cache.get('1')
 trimPictures(cache,new Set(['0','2']))
 assert.ok(cache.has('0') && cache.has('2') && cache.has('599'))
 assert.equal(evicted.width,0)
 assert.equal(cache.size,Math.floor(24*1024*1024/(308*128*4)))
 const visible=new Set(cache.keys())
 trimPictures(cache,visible)
 assert.equal(cache.size,visible.size)
})
test('recently viewed thumbnail survives the next eviction',async()=>{
 const {touchPictures}=await import('../web/thumbnail-cache.ts')
 const cache=new Map(Array.from({length:600},(_,i)=>[String(i),null]))
 touchPictures(cache,new Set(['0']))
 cache.set('600',null)
 trimPictures(cache,new Set(['600']))
 assert.ok(cache.has('0')&&!cache.has('1'))
})

test('two hours of scrubbing keep only recent and visible waveform blocks', async () => {
  const { InputAudioTrack } = await import('mediabunny')
  const { Loudness } = await import('../web/loudness.ts')
  const wave = new Loudness(Object.create(InputAudioTrack.prototype), () => {})
  wave.readBlock = async () => new Float32Array(500).fill(.5)
  for (let i = 0; i < 1440; i++) await wave.read([[i * 5, i * 5 + 1], [0, 1]])
  assert.ok(wave.blocks.size <= 120, String(wave.blocks.size))
  assert.equal(wave.at(0), .5)
  assert.equal(wave.at(7195), .5)
  assert.equal(wave.at(5), 0)
  await wave.read([[5, 6]])
  assert.equal(wave.at(5), .5)
})
