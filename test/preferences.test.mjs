import test from 'node:test'
import assert from 'node:assert/strict'
import {readSamples,learned} from '../web/preferences.ts'
const a={first:96,second:240,rhythm:true,density:2,mark:1,fade:2}
const b={first:120,second:252,rhythm:false,density:1,mark:0,fade:1}
test('mean frame boundaries with majority vote and newest tie break',()=>{
 assert.equal(learned([]),undefined)
 assert.deepEqual(learned([a,b]),{...b,first:108,second:246})
 assert.deepEqual(learned([a,a,b]),{...a,first:104,second:244})
 assert.deepEqual(readSamples(JSON.stringify([a,b])),[a,b])
})
test('reject malformed or private data and impossible frame ranges',()=>{
 for(const raw of ['{','{}','[null]',JSON.stringify(Array(6).fill(a))])assert.deepEqual(readSamples(raw),[])
 for(const patch of [{first:0},{second:355},{first:230},{second:240.1},{word:'private'},{rhythm:1},{density:3},{mark:-1},{fade:4}])
   assert.deepEqual(readSamples(JSON.stringify([{...a,...patch}])),[])
})
