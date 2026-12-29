import test from 'node:test'
import assert from 'node:assert/strict'
import {tone,validTone} from '../web/tone.ts'
test('neutral, low shelf, compression and bounds',()=>{
 const run=eq=>tone(eq,48000,1)(new Float32Array(48000).fill(.5)).at(-1)
 assert.equal(run([0,0,0,0]),.5)
 assert.ok(Math.abs(run([-6,0,0,0])-.25)<.002)
 assert.ok(run([0,0,0,100])<.2)
 for(const bad of [null,[1],[13,0,0,0],[0,0,0,101]]) assert.ok(!validTone(bad))
})
