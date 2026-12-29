import test from 'node:test'
import assert from 'node:assert/strict'
import { audioTiming } from './browser/audio-timing.mjs'

test('decoded audio timing distinguishes gaps, drift and rounding', async () => {
  const check = async (...times) => {
    let closed = 0
    const result = await audioTiming(times.map(([timestamp, duration]) =>
      ({ timestamp, duration, close() { closed++ } })), 1)
    assert.equal(closed, times.length)
    return result
  }
  assert.equal((await check([0, .5], [.5, .5])).warning, false)
  assert.equal((await check([0, .4], [.5, .5])).gapMs, 100)
  assert.equal((await check([0, .4], [.5, .5])).warning, true)
  assert.equal((await check([0, .9])).warning, true)
  assert.equal((await check([.1, .9])).warning, true)
  assert.equal((await check([0, 1.02])).warning, false)
  await assert.rejects(check(), /Empty audio/)
  await assert.rejects(check([NaN, .5]), /Invalid audio/)
})

test('a delayed, short source track keeps its own boundaries', async () => {
  const samples = [{timestamp: .2, duration: .6, close() {}}]
  const result = await audioTiming(samples, 1, .2, .8)
  assert.equal(result.warning, false)
  assert.equal((await audioTiming(samples, 1, 0, .8)).warning, true)
  assert.equal((await audioTiming(samples, 1, .2, 1)).warning, true)
})

test('a longer source track ends at the exported video frame boundary', async () => {
  const samples = [{timestamp: 0, duration: 1, close() {}}]
  assert.equal((await audioTiming(samples, 1, 0, 2)).warning, false)
})
