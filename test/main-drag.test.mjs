import test from 'node:test'
import assert from 'node:assert/strict'
import {add, cutAt, planOf, trim} from 'seamcut-timeline'
import {outputRow} from '../web/timing.ts'
import {bindMain} from '../web/main-drag.ts'

const edit = cutAt(add([],0,4),0,2)
const row = outputRow(edit,planOf(edit),2)
const noop = () => {}
function setup(t, guides) {
  const calls = []
  const editor = {
    pause: noop, limit: (i,side,time) => trim(edit,i,side,time,4,.1),
    trim: (...args) => calls.push(args), move: (...args) => calls.push(args),
  }
  globalThis.document = {createElement: () => ({dataset:{},style:{},remove:noop})}
  t.after(() => {delete globalThis.document})
  const button = {
    isConnected:true, classList:{add:noop,remove:noop}, append:noop, setPointerCapture:noop,
    addEventListener: (type,fn) => {button[type]=fn},
    parentElement:{append:noop,getBoundingClientRect:()=>({left:10})},
  }
  bindMain(button,editor,row,row[0],edit,2,100,guides)
  const start = edge => button.onpointerdown({target:{dataset:{edge}},button:0,isPrimary:true,pointerId:1,clientX:60})
  const drag = x => button.onpointermove({pointerId:1,clientX:x})
  const end = x => button.onpointerup({pointerId:1,clientX:x})
  return {button,start,drag,end,calls}
}

test('2x V1 drag scales both edges and commits once on release',t=>{
  const {start,drag,end,calls}=setup(t)
  start('from'); drag(75); drag(85)
  assert.deepEqual(calls,[])
  end(85)
  start('to'); drag(35); end(35)
  assert.deepEqual(calls,[[0,'from',.5],[0,'to',1.5]])
})
test('V1 lost capture cancels, clicks seek, reorder suppresses pointer click only',t=>{
  const {button,start,drag,end,calls}=setup(t)
  start(); drag(190); button.onlostpointercapture()
  start(); drag(62); end(62)
  assert.deepEqual(calls,[])
  start(); drag(190); end(190)
  assert.deepEqual(calls,[[0,1]])
  let stopped=0
  for(const detail of [1,0]) button.click({detail,stopImmediatePropagation:()=>stopped++})
  assert.equal(stopped,1)
})
test('V1 edges snap in output seconds, Alt bypasses and distant guides are ignored',t=>{
 const {button,start,drag,end,calls}=setup(t,()=>[.78,.75])
 start('to'); drag(34); end(34)
 start('to'); drag(34); button.onpointerup({pointerId:1,clientX:34,altKey:true})
 start('to'); drag(20); end(20)
 assert.deepEqual(calls,[[0,'to',1.5],[0,'to',1.48],[0,'to',1.2]])
})
