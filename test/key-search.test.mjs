import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesShortcut } from '../web/key-search.ts'

test('shortcut matching uses localized labels, chords and current split key', () => {
  const undo = 'Ctrl / ⌘ Z 실행 취소'
  assert.ok(matchesShortcut(undo, ' CTRL+z '))
  assert.ok(matchesShortcut(undo, '⌘Z'))
  assert.ok(matchesShortcut(undo, '실행 취소'.normalize('NFD')))
  assert.ok(matchesShortcut('Enter B 여기서 자르기', '분할'))
  assert.ok(matchesShortcut('Enter B Cut here', 'split'))
  assert.ok(matchesShortcut('Enter B Cut here', 'b'))
  assert.ok(!matchesShortcut('Enter B Cut here', 's'))
  assert.ok(!matchesShortcut(undo, 'Ctrl+Shift+Z'))
  assert.ok(matchesShortcut(' + − 0 Zoom', '-'))
  assert.ok(!matchesShortcut(undo, '+'))
  assert.ok(matchesShortcut(undo, ''))
})
