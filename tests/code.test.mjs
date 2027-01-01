import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicCode, readable } from '../src/code.ts'

test('a patient can type the code in many ways, or paste the whole link', () => {
  for (const typed of ['a3f9c12b', 'A3F9 C12B', ' a3f9-c12b ', 'https://leavelater.amplify.app/c/a3f9c12b', 'leavelater.amplify.app/c/A3F9C12B#gate-77']) {
    assert.equal(clinicCode(typed), 'a3f9c12b')
  }
  for (const wrong of ['', '  ', 'hope clinic!', '../staff', 'https://example.com/']) assert.equal(clinicCode(wrong), '')
  assert.equal(readable('a3f9c12b'), 'a3f9 c12b')
  assert.equal(readable('hope'), 'hope')
})
