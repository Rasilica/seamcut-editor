import test from 'node:test'
import assert from 'node:assert/strict'
import {add, cutAt, toggle, planOf} from 'seamcut-timeline'
import {outputRow, sourceTime} from '../web/timing.ts'

const split = cutAt(add([],0,4),0,1)
const row = (edit,speed=1) => outputRow(edit,planOf(edit),speed)
test('V1 keeps individual cuts even when encoded together',()=>{
  assert.deepEqual(row(split), [{index:0,at:0,end:1},{index:1,at:1,end:4}])
  assert.deepEqual(row(toggle(split,0),2), [{index:1,at:0,end:1.5}])
  assert.deepEqual(row([]), [])
})
test('V1 follows the incoming shot during a dissolve',()=>{
  const edit=split.with(1,{...split[1],begin:{kind:'blend',length:.5}})
  assert.deepEqual(row(edit), [{index:0,at:0,end:.5},{index:1,at:.5,end:3.5}])
  assert.equal(sourceTime(edit,planOf(edit),.5),1)
})

import {dropTarget} from '../web/timing.ts'
test('V1 drops past visible midpoints, skipping excluded pieces in both directions',()=>{
  const visible = row(toggle(cutAt(split,1,2),1))
  assert.deepEqual(dropTarget(visible,0,2), {index:2,line:3})
  assert.deepEqual(dropTarget(visible,2,0), {index:0,line:0})
  assert.equal(dropTarget(visible,0,1.5), undefined)
  assert.equal(dropTarget(visible,2,1), undefined)
})
