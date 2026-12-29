import test from 'node:test'
import assert from 'node:assert/strict'
import {polish} from '../web/polish.ts'

test('only shorten known wording, keeping facts and negation',()=>{
  for(const [source,expected] of [
    ['참가자는 12월 28일 서울에서 3시에 참석할 수가 있습니다.','참가자는 12월 28일 서울에서 3시에 참석할 수 있습니다.'],
    ['예약할 수가 없어요!','예약할 수 없어요!'],
    ['볼 수가 있어요?','볼 수 있어요?'],
    ['확인을 해 주세요.','확인해 주세요.'],
    ['In order to meet Mina in Seoul on May 3, leave at 5.','To meet Mina in Seoul on May 3, leave at 5.'],
    ['We need to leave in order to arrive by 8.','We need to leave to arrive by 8.']
  ]){
    assert.equal(polish(source),expected)
    assert.equal(polish(expected),expected)
  }
})
test('keep quoted speech, counts and unmatched sentences',()=>{
  for(const line of ['“볼 수가 있어요”','참석자 수가 있습니다.','서울에서 3시에 시작할 예정입니다','할 수가 없지는 않아요','"In order to go"','확인을 해 주세요. 다음은요?'])
    assert.equal(polish(line),line)
})

import {sameNumbers} from '../web/polish.ts'
test('reject changed amounts, signs, percentages and dates',()=>{
  assert.ok(sameNumbers('12월 3일에 2,500원!', '12월 3일에 2,500원이에요.'))
  for(const [a,b] of [['3분','30분'],['-5','5'],['50%','50'],['3.1','31'],['12월 3일','3월 12일'],['무료','1원'],['5개','없음']])
    assert.equal(sameNumbers(a,b),false)
})

test('trim stock narration without altering quotes or figures',()=>{
  assert.equal(polish('지금부터 3가지 팁을 알아보도록 하겠습니다.'),'지금부터 3가지 팁을 알아볼게요.')
  assert.equal(polish('“알아보도록 하겠습니다.”'),'“알아보도록 하겠습니다.”')
  assert.equal(polish('Let’s dive into the world of 3D printing.'),'Let’s explore 3D printing.')
})
