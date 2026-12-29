import test from 'node:test'
import assert from 'node:assert/strict'
import {highlights,story} from '../web/story.ts'
const cues=[{from:0,to:58,text:'마지막 답변입니다.”'},{from:58,to:60,text:'그런데 다음은'},
 {from:60,to:65,text:'확인했고'},{from:65,to:105,text:'마지막은'}]
const reply={shorts:[{start:0,end:1,title:'one'},{start:2,end:3,title:'two'}],fixes:[]}
test('trim a short dangling tail before proofreading without touching adjacent candidates',()=>{
 const plan=highlights(cues,reply,105)
 assert.deepEqual(plan.items.map(i=>i.to),[58,105])
 assert.deepEqual(plan.originals,[cues[0],...cues.slice(2)])
 assert.deepEqual(plan.reviewEnds,[2])
})
test('keep short answers and complete endings, including Korean without punctuation',()=>{
 const answer=[{from:0,to:1,text:'네.'},{from:1,to:3,text:'작업 중인데'}, {...cues[2]}, {...cues[3],text:'그랬어요'}]
 const plan=highlights(answer,reply,105)
 assert.deepEqual(plan.items.map(i=>i.to),[3,105])
 assert.deepEqual(plan.reviewEnds,[1])
 assert.equal(story(answer,{from:0,to:3,title:'one'}).to,3)
})
test('reject invalid model ranges before shortening',()=>{
 assert.throws(()=>highlights(cues,{...reply,shorts:[{start:0,end:2,title:'bad'},reply.shorts[1]]},105))
})
test('Korean unfinished enumeration needs review and complete past tense does not',()=>{
 const plan=highlights(cues.map((c,i)=>({...c,text:['가고','그리고요','확인했고','끝났다'][i]})),reply,105)
 assert.deepEqual(plan.reviewEnds,[1])
})
test('protect Korean counts automatically but keep explicit corrections',async()=>{
 const {proofread,confirmed}=await import('../web/story.ts')
 const lines=[{from:0,to:1,text:'세명'}]
 assert.deepEqual(proofread(lines,{fixes:[['세명','네명']]}).changes,[])
 assert.equal(confirmed(lines,'세명=네명').cues[0].text,'네명')
})
