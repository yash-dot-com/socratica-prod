import test from 'node:test'
import assert from 'node:assert/strict'
import { closeAndParseJson } from '../worker/do/closeAndParseJson.ts'

test('valid JSON ending in an escaped backslash parses', () => {
 assert.deepEqual(
  closeAndParseJson('{"actions":[{"_type":"message","text":"x\\\\"}]}'),
  { actions: [{ _type: 'message', text: 'x\\' }] },
 )
})

test('escaped quotes inside strings do not close them', () => {
 assert.deepEqual(closeAndParseJson('{"text":"say \\"hi\\""}'), { text: 'say "hi"' })
})

test('truncated JSON is still repaired', () => {
 assert.deepEqual(closeAndParseJson('{"actions":[{"_type":"message","text":"hi"'), {
  actions: [{ _type: 'message', text: 'hi' }],
 })
 assert.deepEqual(closeAndParseJson('{"text":"cut off'), { text: 'cut off' })
})
