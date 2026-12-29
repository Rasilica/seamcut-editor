import test from 'node:test'
import assert from 'node:assert/strict'
import {pick,grouped,paste,shift} from '../web/selection.ts'
import {validLinks} from '../web/mix.ts'
const v={at:2,link:1,row:1,duration:2},a={at:2,link:1,duration:2},b={at:5,duration:1,row:1}
const media={insets:[v,b],background:[a]}
test('select linked, group, move, unlink group',()=>{
 const both=pick(media,[v])
 assert.deepEqual(both.background,[a])
 const g=grouped(media,media,true)
 assert.deepEqual(pick(g,[g.background[0]]),g)
 assert.equal(shift(g,g,1,10).insets[1].at,6)
 assert.equal(shift(g,g,-3,10),g)
 assert.equal(grouped(g,g,false).background[0].group,undefined)
 const locked={...g,background:[{...a,locked:true}]}
 assert.equal(shift(locked,locked,1,10),locked)
 assert.ok(!validLinks([{...b,group:-1}],[]))
})
test('copies preserve spacing, remap group, link and row, respect project limits',()=>{
 const g=grouped(media,media,true)
 const out=paste(g,g,10,15)
 assert.deepEqual(out.insets.map(c=>c.at),[2,5,10,13])
 assert.notEqual(out.insets[2].group,out.insets[0].group)
 assert.notEqual(out.insets[2].row,1)
 assert.equal(out.insets[2].row,out.insets[3].row)
 assert.notEqual(out.insets[2].link,1)
 assert.ok(validLinks(out.insets,out.background))
 assert.equal(paste(g,g,13,15),g)
 const full={...g,insets:Array(128).fill(b)}
 assert.equal(paste(full,g,0,15),full)
})

test('move adjacent clips to another lane atomically with no partial edits',async()=>{
 const {transfer}=await import('../web/selection.ts')
 const pair=[{at:0,duration:2,row:7},{at:2,duration:2,row:7}]
 const part={insets:pair,background:[]}
 const data={...part,insets:[...pair,{at:4,duration:2}]}
 const result=transfer(data,part,-1,0,12)
 assert.equal(new Set(result.media.insets.map(c=>c.row)).size,1)
 assert.deepEqual(result.part.insets.map(c=>c.at),[0,2])
 assert.equal(transfer(data,part,-1,1,12),null)
 assert.equal(transfer(data,part,1,0,12),null)
 assert.equal(transfer({...data,insets:[...pair,{at:4,locked:true}]},part,-1,0,12),null)
 const sound={at:0,duration:1}
 const mixed={insets:data.insets,background:[{at:3,duration:1},sound]}
 const moved=transfer(mixed,{...part,background:[sound]},-1,0,12)
 assert.equal(moved.media.background[0].row,moved.media.background[1].row)
 assert.equal(moved.part.background.length,1)
})
test('duplicating detached audio leaves only one owner',()=>{
 const m={insets:[],background:[{at:0,duration:2,mainId:1}]}
 const result=paste(m,m,2,6)
 assert.deepEqual(result.background.map(c=>c.mainId),[1,undefined])
})

test('split a linked video in place, then lift its right half onto a new track',async()=>{
 const {splitVideo}=await import('../web/selection.ts')
 const {placeClip,syncPair}=await import('../web/mix.ts')
 const video={...v,offset:.5,keys:[{time:1}]},audio={...a,offset:.5,eq:[1,0,0,0]}
 const data={insets:[video,b],background:[audio]}
 const cut=splitVideo(data,pick(data,[video]),3)
 const next=syncPair(data,cut.media)
 assert.deepEqual(next,cut.media)
 assert.ok(validLinks(next.insets,next.background))
 assert.deepEqual(next.insets.map(x=>[x.at,x.duration,x.offset]),[[2,1,.5],[3,1,1.5],[5,1,undefined]])
 assert.equal(cut.part.insets[0].keys,video.keys)
 assert.equal(cut.part.background[0].eq,audio.eq)
 assert.notEqual(cut.part.insets[0].link,1)
 const lifted=placeClip(next.insets,1,-1)
 assert.equal(lifted.at(-1).row,undefined)
 assert.ok(validLinks(lifted,next.background))
})
test('split rejects boundaries, locked partners, overflow and ambiguous selection',async()=>{
 const {splitVideo}=await import('../web/selection.ts')
 for(const t of [2,4,NaN,1,5]) assert.equal(splitVideo(media,pick(media,[v]),t),null)
 for(const data of [media,{insets:[v],background:[{...a,locked:true}]},{insets:Array(128).fill(v),background:[a]}])
   assert.equal(splitVideo(data,data,3),null)
 const lone={insets:[{at:0,duration:3}],background:[]}
 const out=splitVideo(lone,lone,1)
 assert.ok(out.media.insets[0].row && out.media.insets[0].row===out.media.insets[1].row)
 assert.equal(out.media.insets[1].offset,1)
})

test('moving a linked video to V3 keeps audio on A2 and shifts it in time',async()=>{
 const {transfer}=await import('../web/selection.ts')
 const data={insets:[v,{at:6,duration:1}],background:[a]}
 const out=transfer(data,pick(data,[v]),-1,1,10)
 assert.ok(out)
 assert.equal(out.part.insets[0].row,out.media.insets[1].row)
 assert.equal(out.part.background[0].at,3)
 assert.ok(validLinks(out.media.insets,out.media.background))
})
test('align linked group start to playhead without losing relative timing',async()=>{
 const {alignStart}=await import('../web/selection.ts')
 const g=grouped(media,media,true)
 const next=alignStart(g,g,1,10)
 assert.deepEqual(next.insets.map(c=>c.at),[1,4])
 assert.equal(next.background[0].at,1)
 assert.equal(alignStart(g,g,8,10),g)
})
