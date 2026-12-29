import {voices} from '../web/voice-style.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
test('validate stored voice samples',()=>{
 const valid=[{name:'채널',example:'이렇게 해 봐요.'}]
 assert.deepEqual(voices(JSON.stringify(valid)),valid)
 for(const data of [null,[null],[{}],[{name:'a',example:' '}],[{name:'a',example:'x'.repeat(301)}]])
   assert.throws(()=>voices(JSON.stringify(data)))
})
