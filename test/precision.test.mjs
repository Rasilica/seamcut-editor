import test from 'node:test'
import assert from 'node:assert/strict'
import { add, cutAt, lengthOf, toggle } from 'seamcut-timeline'
import { drawMarks, rippleTrim, adjacent, toggleMark } from '../web/precision.ts'

const edit = cutAt(add([], 0, 8), 0, 4)
test('Q and W shorten only the targeted side even at a continuous cut', () => {
  const q = rippleTrim(edit, 1, 5, 'from')
  const w = rippleTrim(edit, 0, 1, 'to')
  assert.equal(lengthOf(q), 7)
  assert.equal(lengthOf(w), 5)
  assert.equal(q[0], edit[0])
  assert.equal(w[1], edit[1])
  assert.equal(q[1].id, edit[1].id)
  const removed = toggle(edit, 0)
  assert.equal(rippleTrim(removed, 0, 2, 'from'), removed)
  for (const time of [0, 4, 5, NaN]) assert.equal(rippleTrim(edit, 0, time, 'to'), edit)
})
test('markers toggle at frame precision and navigation skips the current point', () => {
  const marks = toggleMark([3], 1)
  assert.deepEqual(marks, [1, 3])
  assert.deepEqual(toggleMark(marks, 1.0001), [3])
  assert.equal(adjacent(marks, 1, 1), 3)
  assert.equal(adjacent(marks, 3, -1), 1)
  assert.equal(adjacent(marks, 3, 1), undefined)
})
test('fixed markers outside the shortened edit disappear until undo', t => {
  let pins
  globalThis.document = {
    getElementById: () => ({ replaceChildren: (...items) => { pins = items.map(pin => pin.style.left) } }),
    createElement: () => ({ style: {} }),
  }
  t.after(() => { delete globalThis.document })
  const marks = [1, 6]
  drawMarks(marks, rippleTrim(edit, 1, 6, 'to'))
  assert.equal(pins.length, 1)
  drawMarks(marks, edit)
  assert.deepEqual(pins, ['12.5%', '75%'])
})
