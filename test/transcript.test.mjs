import test from 'node:test'
import assert from 'node:assert/strict'
import {add} from 'seamcut-timeline'
import {cutLine, hints} from '../web/transcript.ts'

test('remove only the current occurrence and never remove everything',()=>{
  const edit=add(add([],0,4),0,4)
  const cue={source:0,id:1,text:'hello',from:1,to:2}
  const kept=cutLine(edit,[cue],cue,5.2).filter(p=>!p.isRemoved)
  assert.deepEqual(kept.map(p=>[p.from,p.to]),[[0,4],[0,1],[2,4]])
  assert.equal(cutLine(edit,[cue],cue,3),edit)
  const single=add([],0,4), whole={...cue,from:0,to:4}
  assert.equal(cutLine(single,[whole],whole,1),single)
})
test('flag nearby repeated lines and isolated fillers only',()=>{
  const cues=['서울 여행!','음…','서울 여행','um','음악','서울 여행'].map((text,i)=>({text,from:i===5?60:i,to:i===5?61:i+1}))
  assert.deepEqual(hints(cues),['','filler','repeat','filler','',''])
})

test('a transcript cut clears prior range marks and a new range preserves the cut', async t=>{
  const {bindRange}=await import('../web/range.ts')
  const nodes=new Map()
  function node(id) {
    if(!nodes.has(id)) nodes.set(id,{style:{},setAttribute(){},contains(){return false}})
    return nodes.get(id)
  }
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  globalThis.document={getElementById:node,querySelector:s=>node(s.slice(1))}
  let edit=add([],0,5), now=0
  const sync=bindRange({
    edit:()=>edit,now:()=>now,ready:fn=>fn(),pause(){},text:{},
    videoOf:()=>({single:{at:async timestamp=>({timestamp,duration:.04})}}),
    placeToCut:async(_,time)=>time,change:next=>{edit=next},describe:assert.fail,
  })
  async function mark(id,time){
    now=time
    node(id).onclick()
    await new Promise(resolve=>setImmediate(resolve))
  }
  await mark('mark-in',1)
  await mark('mark-out',1.96)
  assert.equal(node('range-remove').disabled,false)
  const cue={id:0,source:0,from:1,to:2,text:'test'}
  edit=cutLine(edit,[cue],cue,1.5)
  sync()
  assert.equal(node('range-tools').hidden,true)
  assert.equal(node('range-remove').disabled,true)
  node('range-toggle').onclick()
  await mark('mark-in',3)
  await mark('mark-out',3.96)
  node('range-remove').onclick()
  assert.deepEqual(edit.filter(p=>p.isRemoved).map(p=>[p.from,p.to]),[[1,2],[3,4]])
})
