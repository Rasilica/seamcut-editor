import test from 'node:test'
import assert from 'node:assert/strict'
import { mixPair, checkLevels } from '../web/dual.ts'

test('independent gain, mute and clipping',()=>{
 const a=Float32Array.of(1,-1), b=Float32Array.of(1,1)
 assert.deepEqual(mixPair(a,b,[.25,.5]),Float32Array.of(.75,.25))
 assert.deepEqual(mixPair(a,b,[0,1]),b)
 assert.deepEqual(mixPair(a,b,[1,0]),a)
 assert.deepEqual(mixPair(a,b,[1,1]),Float32Array.of(1,0))
})

test('project levels must be a bounded numeric pair',()=>{
 checkLevels([0,1])
 for(const bad of [null,[],[0],[0,1,2],[-1,0],[0,1.1],[NaN,0],['1',0]]) assert.throws(()=>checkLevels(bad))
})

test('44.1 kHz mono expands to aligned stereo windows at 48 kHz',async()=>{
 const {convertPCM,validStem}=await import('../web/dual.ts')
 const mono=Float32Array.from({length:44101},(_,i)=>i/44100)
 const out=convertPCM(mono,44100,1,48000,2,48000,0)
 assert.equal(out.length,96000)
 for(const i of [0,1,24000,47999]){
   assert.ok(Math.abs(out[i*2]-i/48000)<1e-6)
   assert.equal(out[i*2],out[i*2+1])
 }
 const stereo=Float32Array.of(0,1,1,0)
 assert.deepEqual(convertPCM(stereo,48000,2,48000,2,1,.5),Float32Array.of(.5,.5))
 assert.ok(validStem({track:1,from:0,to:2}))
 for(const bad of [null,{track:2,from:0,to:2},{track:1,from:-1,to:1},{track:0,from:1,to:1}]) assert.ok(!validStem(bad))
})

test('short fades meet once and preserve source offset',async()=>{
 const {fadeEnds}=await import('../web/automation.ts')
 assert.deepEqual(fadeEnds(2,.25),[{time:2,gain:0},{time:2.125,gain:1},{time:2.25,gain:0}])
 assert.deepEqual(fadeEnds(0,4).map(k=>k.time),[0,.5,3.5,4])
})
