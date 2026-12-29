import test from 'node:test'
import assert from 'node:assert/strict'
import {suggest} from '../web/recipe.ts'
const cues=[{from:1,to:2,text:'잠시만요 무음 쇼츠'},{from:4,to:6,text:'잠시만요'}]
test('literal removal excludes matching cue ranges, ignores command words inside quotes',()=>{
 assert.deepEqual(suggest('“잠시만요” 삭제',8,cues).keep,[[0,1],[2,4],[6,8]])
 const plan=suggest('remove "무음 쇼츠"',8,cues)
 assert.equal(plan.portrait,false)
 assert.deepEqual(plan.keep,[[0,1],[2,8]])
 assert.deepEqual(suggest('delete "MISSING"',8,[]).keep,[[0,8]])
})
test('empty, unsupported or destructive commands are rejected',()=>{
 for(const q of ['“ ” 삭제','"잠시만요" 삭제 안 함','remove "shorts','“잠시만요” 삭제'])
   assert.throws(()=>suggest(q,2,[{from:0,to:2,text:'잠시만요'}]))
})
