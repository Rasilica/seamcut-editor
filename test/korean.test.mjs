import test from 'node:test'
import assert from 'node:assert/strict'
import {confirmed,proofread,highlights} from '../web/story.ts'
const nfd='맞다가'.normalize('NFD')
const cues=[{from:0,to:2,text:'지도 '+nfd+' 20명'},{from:2,to:4,text:'그랬어요'.normalize('NFD')}]
test('Korean corrections work across normalization forms and preserve other text',()=>{
 const out=confirmed(cues,'맞다가=봤다가')
 assert.equal(out.cues[0].text,'지도 봤다가 20명')
 assert.deepEqual(out.cues[1],cues[1])
 assert.equal(confirmed([{...cues[0],text:'맞다가'}],nfd+'=봤다가').changes.length,1)
})
test('equivalent spellings count as duplicates',()=>{
 const input=[...cues,{from:4,to:6,text:'맞다가'}]
 assert.deepEqual(proofread(input,{fixes:[['맞다가','봤다가'],['20명','30명']]}).cues,input)
})
test('decomposed sentence endings are recognized',()=>{
 const reply={shorts:[{start:0,end:0,title:'지도'},{start:1,end:1,title:'결론'}],fixes:[]}
 assert.deepEqual(highlights(cues,reply,4).reviewEnds,[1])
})
