import test from 'node:test'
import assert from 'node:assert/strict'
import {original,neutral} from 'seamcut/editor'
import {effects} from '../web/effects.ts'

test('preserve grade, other tracks and audio flags across an effect plan',()=>{
  const view={...original,grade:{...neutral,look:{mids:'#123456'}},audio:{gate:true,normalize:false,duck:false}}
  const state={view,background:[{row:8},{row:3},{row:8}]}
  const plan=effects(state,{voice:'warm',duck:true,track:2,volume:0,bend:-100},false).settings
  assert.deepEqual(plan.background.map(x=>x.mixGain),[0,undefined,0])
  assert.equal(plan.view.grade.look.mids,'#123456')
  assert.equal(plan.view.audio.gate,true)
  assert.equal(plan.view.audio.duck,true)
  assert.deepEqual(plan.view.audio.eq,[3,1,-2,30])
  assert.equal(effects(plan,{voice:'reset'},true).settings.view.audio.eq,undefined)
  assert.equal(view.audio.duck,false)
  assert.equal(state.background[0].mixGain,undefined)
  for(const x of [null,[],{}, {voice:'other'}, {track:1,volume:20},{track:2,volume:101},{bend:1.1},{duck:1},{voice:'warm',extra:1}])
    assert.throws(()=>effects(state,x,true))
})
