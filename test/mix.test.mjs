import test from 'node:test'
import assert from 'node:assert/strict'
import {syncPair, audible, moveRow, validLinks} from '../web/mix.ts'
const v={link:1,at:1,duration:3,name:'v',size:1}, a={...v,volume:.5}
const base={insets:[v],background:[a]}
test('linked trim, independent volume, deletion and unlink',()=>{
 const changed={...v,at:2,duration:2,offset:1}
 assert.deepEqual(syncPair(base,{insets:[changed]}).background,[{...changed,volume:.5}])
 assert.equal(syncPair(base,{background:[{...a,at:3}]}).insets[0].at,3)
 assert.deepEqual(syncPair(base,{background:[]}).insets,[])
 assert.deepEqual(syncPair(base,{insets:[{...v,link:undefined}]}).background,[{...a,link:undefined}])
 assert.equal(syncPair({...base,background:[{...a,locked:true}]},{insets:[]}).insets[0],v)
})
test('solo preserves mute, order respects locks',()=>{
 const s={solo:true}, m={off:true}
 assert.deepEqual(audible([a,s,m]),[s])
 assert.deepEqual(audible([a,m]),[a])
 assert.deepEqual(moveRow([a,s],1,0),[s,a])
 const locked=[a,{locked:true},s]
 assert.equal(moveRow(locked,0,2),locked)
})
test('invalid links rejected',()=>{
 assert.ok(validLinks([v],[a]))
 assert.ok(validLinks([],[]))
 assert.ok(!validLinks([v,v],[a]))
 assert.ok(!validLinks([v],[]))
 assert.ok(!validLinks([v],[{...a,name:'other'}]))
 assert.ok(!validLinks([],[{solo:'true'}]))
})

test('adjacent clips share a lane, overlaps and locked destinations stay intact',async()=>{
 const {placeClip,validRows}=await import('../web/mix.ts')
 const clips=[{at:0,duration:2},{at:2,duration:2},{at:1,duration:1}]
 const grouped=placeClip(clips,1,0)
 assert.ok(grouped[0].row && grouped[0].row===grouped[1].row)
 assert.equal(placeClip(grouped,2,0),grouped)
 assert.ok(!validRows([{row:-1,at:0}]))
 assert.ok(!validRows([{...grouped[0]}, {...grouped[1],at:1}]))
 assert.ok(validRows(grouped))
 const locked=[{...clips[0],locked:true},clips[1]]
 assert.equal(placeClip(locked,1,0),locked)
 assert.equal(placeClip(grouped,1,-1)[1].row,undefined)
})

test('reordering keeps all clips of a track together',async()=>{
 const {moveTrack,rowIds}=await import('../web/mix.ts')
 const rows=[{at:0,row:7},{at:2,row:7},{at:0}]
 assert.deepEqual(rowIds(rows),[0,0,1])
 assert.deepEqual(moveTrack(rows,1,2),[rows[2],rows[0],rows[1]])
 const locked=[{...rows[0],locked:true},...rows.slice(1)]
 assert.equal(moveTrack(locked,1,2),locked)
 assert.equal(moveTrack(rows,0,-1),rows)
})

test('track trim preserves clip levels and respects solo, automation and locks',async()=>{
 const {setTrim,peakAt,validRows,placeClip}=await import('../web/mix.ts')
 const rows=[{at:0,row:1,duration:2,volume:.8,offset:1,gainKeys:[{time:1,gain:0},{time:3,gain:1}]},
   {at:2,row:1,duration:2,volume:.4},{at:4,volume:1}]
 const mixed=setTrim(rows,0,.5)
 assert.deepEqual(audible(mixed).map(r=>r.volume),[.4,.2,1])
 assert.deepEqual(rows.map(r=>r.volume),[.8,.4,1])
 assert.equal(peakAt(mixed[0],1,false,(_,time)=>time===2?.5:0),.1)
 assert.equal(peakAt(mixed[0],2,false,()=>1),0)
 assert.equal(peakAt(mixed[0],1,true,()=>1),0)
 assert.equal(peakAt({...mixed[0],off:true},1,false,()=>1),0)
 const locked=rows.with(1,{...rows[1],locked:true})
 assert.equal(setTrim(locked,0,.3),locked)
 assert.equal(setTrim(rows,0,-1),rows)
 assert.equal(placeClip(mixed,2,0)[0].mixGain,.5)
 assert.ok(!validRows([{at:0,mixGain:2}]))
 assert.ok(!validRows(mixed.with(0,rows[0])))
})
