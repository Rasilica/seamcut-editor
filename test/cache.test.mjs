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
