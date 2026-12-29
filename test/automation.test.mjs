import test from 'node:test'
import assert from 'node:assert/strict'
import {crossfade,gainAt,validGain} from '../web/automation.ts'

test('source-anchored gain interpolates and holds endpoints',()=>{
 const keys=[{time:2,gain:1},{time:4,gain:0}]
 assert.ok(validGain(keys))
 assert.equal(gainAt(keys,1),1)
 assert.equal(gainAt(keys,3),.5)
 assert.equal(gainAt(keys,5),0)
 assert.equal(gainAt(undefined,4),1)
 for(const bad of [null,{},[null],keys.toReversed(),[keys[0],keys[0]],[{time:-1,gain:1}],[{time:0,gain:2}],Array(513).fill(keys[0])]) assert.ok(!validGain(bad))
})
test('one second crossfade keeps picture sync and complementary gain',()=>{
 const args=[{from:1,to:5},{from:8,to:12},0,1,6,12]
 const [a,b]=crossfade(...args)
 assert.deepEqual([a.at,a.duration,b.at,b.duration,b.offset],[0,4.5,3.5,4.5,7.5])
 for(const t of [3.5,3.75,4,4.5]){
   assert.equal(gainAt(a.gainKeys,t+1),4.5-t)
   assert.equal(gainAt(b.gainKeys,t+4),t-3.5)
 }
 for(const change of [{4:5},{3:0},{3:9},{1:{from:0,to:4}},{5:11}]) assert.equal(crossfade(...Object.assign([...args],change)),null)
})

test('ducking merges nearby speech, respects source offset and ramps',async()=>{
 const {duckKeys}=await import('../web/automation.ts')
 assert.deepEqual(duckKeys([],3,4),[])
 const keys=duckKeys([[1,1.5],[1.6,2],[3.9,4]],3,4)
 assert.ok(validGain(keys))
 assert.deepEqual([3,4,4.55,5,6,7].map(t=>gainAt(keys,t)),[1,.25,.25,.25,1,.25])
 assert.equal(keys.length,7)
 assert.deepEqual(duckKeys([[0,4]],3,4),[{time:3,gain:.25},{time:7,gain:.25}])
})

test('move one source key across another without overwriting or creating points',async()=>{
 const {moveGain}=await import('../web/automation.ts')
 const keys=[{time:2,gain:1},{time:4,gain:0}]
 const target={time:5,gain:.3}
 assert.deepEqual(moveGain(keys,0,target),[keys[1],target])
 assert.equal(keys[0].time,2)
 for(const time of [4,4.00000001,-1,NaN]) assert.equal(moveGain(keys,0,{...target,time}),null)
 assert.equal(moveGain(keys,2,target),null)
})
