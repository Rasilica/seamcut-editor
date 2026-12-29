import test from 'node:test'
import assert from 'node:assert/strict'
import {add,cutAt,move,toggle} from 'seamcut-timeline'
import {follow} from '../web/follow.ts'

const first=add([],0,4), split=cutAt(first,0,1)
const layers=[1,2].map(file=>({file,stemId:first[0].id,at:0,duration:4,volume:.5}))
const time=rows=>rows.map(a=>[a.file,a.at,a.offset,a.duration])
test('split, ripple, move and trim both stems in source time',()=>{
 const rows=follow(first,split,layers)
 assert.deepEqual(time(rows),[[1,0,0,1],[1,1,1,3],[2,0,0,1],[2,1,1,3]])
 assert.deepEqual(time(follow(split,split.slice(1),rows)),[[1,0,1,3],[2,0,1,3]])
 assert.deepEqual(time(follow(split,move(split,0,1),rows)),[[1,3,0,1],[1,0,1,3],[2,3,0,1],[2,0,1,3]])
 assert.equal(follow(split,split.with(1,{...split[1],from:2}),rows)[1].offset,2)
})
test('exclude and restore preserve mute and unrelated sounds, lock blocks changes',()=>{
 const bg={file:3,at:2}, off=toggle(first,0)
 const rows=follow(first,off,[{...layers[0],off:true},layers[1],bg])
 assert.ok(rows[1].skipped)
 const back=follow(off,first,rows)
 assert.ok(!back[1].skipped && back[0].off)
 assert.equal(back[2],bg)
 assert.equal(follow(first,split,[{...layers[0],locked:true}]),null)
})

test('substitutions, collisions and track limits fail atomically',()=>{
 const derived=first.with(0,{...first[0],source:1})
 assert.equal(follow(first,derived,layers),null)
 assert.equal(follow(first,derived,layers,layers).length,2)
 assert.equal(follow(first,split,[...layers,...Array(125).fill({at:0})]),null)
 assert.equal(follow(first,split,[{...layers[0],row:2},{at:0,duration:2,row:2}]),null)
})

test('excluded solo does not mute other tracks',async()=>{
 const {soloing,audible}=await import('../web/mix.ts')
 const rows=follow(first,toggle(first,0),[{...layers[0],solo:true},{file:3,at:0}])
 assert.equal(soloing(rows),false)
 assert.deepEqual(audible(rows),[{file:3,at:0}])
})
