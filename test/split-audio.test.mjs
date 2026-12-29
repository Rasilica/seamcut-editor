import test from 'node:test'
import assert from 'node:assert/strict'
import { splitAudio } from '../web/split-audio.ts'

const left={from:1,to:5}, right={from:8,to:12}
test('J and L move the sound cut, preserving source sync and total duration',()=>{
 for(const delta of [-.5,.5]){
  const [a,b]=splitAudio(left,right,3,delta,6,12)
  assert.deepEqual(a,{at:3,offset:1,duration:4+delta})
  assert.deepEqual(b,{at:7+delta,offset:8+delta,duration:4-delta})
  assert.equal(a.at+a.duration,b.at)
  assert.equal(b.at+b.duration,11)
 }
})
test('reject short handles, invalid amounts and exhausted clips',()=>{
 for(const d of [0,NaN,Infinity,-4,4]) assert.equal(splitAudio(left,right,0,d,12,12),null)
 assert.equal(splitAudio(left,right,0,.5,5,12),null)
 assert.equal(splitAudio(left,{from:0,to:4},0,-.5,6,4),null)
 assert.equal(splitAudio(left,right,0,-.5,6,11),null)
})
