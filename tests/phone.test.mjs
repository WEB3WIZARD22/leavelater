import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forget, recall, remember } from '../src/phone.ts'

test('the phone remembers a note, and forgets it for good', () => {
  remember('note.hope', 'Headache for 3 days')
  assert.equal(recall('note.hope'), 'Headache for 3 days')
  assert.equal(recall('note.mercy'), null)
  forget('note.hope')
  assert.equal(recall('note.hope'), null)
})
