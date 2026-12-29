import test from 'node:test'
import assert from 'node:assert/strict'
import {delivery,spoken} from '../web/direction.ts'
const lines=['진짜 딸기야?', '정답은 토마토!', '그냥 쉬어요.']
const plan=['딸기','토마토','쉬어요'].map((word,i)=>({word,tone:['question','punch','calm'][i]}))
test('only accept three exact highlights and known tones',()=>{
 assert.deepEqual(delivery(lines,plan),plan)
 for(const bad of [null,[],[...plan,plan[0]],...['','사과',' '].map(word=>[{word,tone:'calm'},...plan.slice(1)]),[{...plan[0],tone:'bad'},...plan.slice(1)]])
   assert.throws(()=>delivery(lines,bad))
})
test('leave breathing room and delay the reveal without rewriting',()=>{
 for(const [i,line] of lines.entries()){
  assert.equal(spoken(line,0,plan[i]).text,'')
  assert.equal(spoken(line,.65,plan[i]).text,line)
  assert.equal(spoken(line,.99,plan[i]).text,'')
 }
 assert.equal(spoken(lines[0],.2,plan[0]).text,'진짜')
 assert.equal(spoken(lines[1],.2,plan[1]).text,lines[1])
 assert.equal(spoken(lines[2],.08,plan[2]).text,'')
})
