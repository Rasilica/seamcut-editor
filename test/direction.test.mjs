import test from 'node:test'
import assert from 'node:assert/strict'
import {styles,timing,audit,pick,clicks} from '../web/direction.ts'
const scenes=['왜?', '한번 썰어 보면 안쪽에 딸기가 가득 들어 있어요.', '딱 하나만 고르면?'].map(script=>({title:'딸기',script,motion:'bars'}))
test('six styles with frame-aligned cuts and classic compatibility',()=>{
 assert.equal(styles.length,7)
 assert.deepEqual(timing(scenes,0),[0,5,10,15])
 for(let i=1;i<=6;i++){
  const t=timing(scenes,i)
  assert.equal(t[3],15)
  assert.ok(t[1]<t[2]-t[1])
  assert.ok(t.every(x=>Number.isInteger(x*24)))
  const samples=clicks(t)
  assert.equal(samples.length,720000)
  assert.ok(t.slice(1,3).every(x=>samples[x*48000+10]!==0))
  assert.equal(samples[0],0)
 }
})
test('warn on repetition and map assets by name',()=>{
 assert.ok(audit(scenes,[0,1,2]).length)
 assert.deepEqual(pick(['coffee.jpg','딸기.jpg'],scenes),[1,0,-1])
 assert.deepEqual(pick([],scenes),[-1,-1,-1])
})
test('skip black lead-in and avoid a scene jump',async()=>{
 const {bestWindow}=await import('../web/direction.ts')
 const black=[0,0],a=[60,180],b=[75,155]
 assert.equal(bestWindow([[black,a,b],[a,b,a],[a,[250,5],b]]),1)
 assert.equal(bestWindow([[a,a,a],[a,a,a]]),0)
})
test('rhythm keeps 360 frames, gives more time to reading and respects phrase breaks',async()=>{
 const {cue}=await import('../web/direction.ts')
 for(let i=0;i<styles.length;i++){
  const t=timing(scenes,i,true)
  assert.equal(t[3],15)
  assert.ok(t[1]<4 && t[2]-t[1]>5)
  assert.ok(t.every(x=>Number.isInteger(x*24)))
 }
 const line='반으로 갈라 보면, 딸기가 가득 들어 있어요.'
 assert.equal(cue(line,0).text,'')
 assert.equal(cue(line,.25).text,'반으로 갈라 보면,')
 assert.equal(cue(line,.75).text,'딸기가 가득 들어 있어요.')
 assert.equal(cue(line,.99).text,'')
 assert.ok(cue(line,.99).shade>0)
 assert.equal(cue('왜?',.99).shade,0)
 assert.equal(cue('왜?',.5).text,'왜?')
 const emoji='🍓'.repeat(30)
 assert.equal(cue(emoji,.25).text+cue(emoji,.75).text,emoji)
})
test('prefer a pause, otherwise use low motion and avoid needless drift',async()=>{
 const {cutShift}=await import('../web/direction.ts')
 const motion=Array(21).fill(30)
 assert.equal(cutShift(motion,[]),0)
 motion[6]=0
 assert.equal(cutShift(motion,[]),-4)
 assert.equal(cutShift(motion,[5,6]),5)
 assert.equal(cutShift(motion.map(()=>.2),[]),0)
})
