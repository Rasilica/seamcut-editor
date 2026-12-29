import test from 'node:test'
import assert from 'node:assert/strict'
import {add} from 'seamcut-timeline'
import * as project from '../web/project.ts'
test('ignore damaged autosaves and retain handles on a valid backup',()=>{
 const backup={files:[{name:'x',size:1,handle:{}}],edit:add([],0,4)}
 const bad={...backup,edit:[]}
 assert.equal(project.validCopy(bad),undefined)
 assert.equal(project.validCopy(bad)??project.validCopy(backup),backup)
 assert.equal(project.validCopy(undefined),undefined)
})
test('portable recovery keeps edits, retiming, titles, media and rejects missing source time',()=>{
 const ref={name:'원본.mp4',size:32,handle:{},lastModified:12}
 const backup={
   files:[{...ref,steps:[{mode:'double',from:0,to:4}]}],
   edit:add([],0,2),words:[{id:1,source:0,from:.2,to:1,text:'자막'}],
   background:[{...ref,name:'voice.wav',volume:.5,at:.5}],
   insets:[{...ref,name:'art.png',x:0,y:0,scale:25,opacity:100,at:1,duration:1}],
 }
 const saved=project.encodeProject(backup)
 const restored=project.parseProject(saved)
 assert.equal(restored.files[0].handle,undefined)
 assert.deepEqual(restored.words,backup.words)
 assert.equal(project.validCopy(backup),backup)
 assert.ok(project.fits(restored,[{length:2}]))
 assert.ok(!project.fits(restored,[{length:1}]))
 assert.throws(()=>project.parseProject(saved.replace('"size":32','"handle":{}')))
 assert.throws(()=>project.encodeProject({...backup,edit:add([],0,3)}))
})
test('retimed recovery preserves cue boundaries and channel order',async()=>{
 const {substitute,reverseChannels}=await import('../web/retime.ts')
 const cue={id:1,source:0,from:1,to:2,text:'hello'}
 const out=substitute(add([],0,4),[cue],0,1,{from:0,to:4,mode:'reverse'})
 assert.deepEqual(out.words,[cue,{...cue,id:2,source:1,from:2,to:3}])
 assert.deepEqual([...reverseChannels(new Float32Array([1,2,3,4]),2)],[3,4,1,2])
 assert.throws(()=>reverseChannels(new Float32Array(3),2))
})
test('failed stem handle is removed on retry alongside main and inset handles',()=>{
 const file={name:'x',size:1,handle:{}}
 const copy={files:[file,file],background:[file],insets:[file]}
 const retry=project.retryMissing(copy,[true,false,false,false])
 assert.equal(retry.files[0],file)
 assert.equal(retry.files[1].handle,undefined)
 assert.equal(retry.background[0].handle,undefined)
 assert.equal(retry.insets[0].handle,undefined)
 assert.ok(file.handle)
})

test('null track lists cannot displace a usable autosave backup', () => {
  const backup = { files: [{name:'x',size:1}], edit: add([],0,4) }
  for (const key of ['background', 'insets']) {
    const latest = { ...backup, [key]: null }
    assert.equal(project.validCopy(latest) ?? project.validCopy(backup), backup)
  }
})
test('fixed markers survive recovery, including points hidden by a trim', () => {
  const old = { files: [{name:'clip.mp4', size:1}], edit:add([],0,2) }
  const roundTrip = value => project.parseProject(project.encodeProject(value))
  assert.deepEqual(roundTrip(old), old)
  const marked = {...old, marks:[0, 1.25, 3]}
  assert.deepEqual(roundTrip(marked), marked)
  assert.equal(project.validCopy(marked), marked)
  for (const marks of [null, '0', [-1], [1, 1], [2, 1], [null], ['2'], [Infinity], Array.from({length:20001}, (_, i) => i)]) {
    assert.throws(() => roundTrip({...old, marks}), RangeError)
  }
})
