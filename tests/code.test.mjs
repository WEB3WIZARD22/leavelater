import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicCode, matching, readable } from '../src/code.ts'

test('a patient can type the code in many ways, or paste the whole link', () => {
  for (const typed of ['a3f9c12b', 'A3F9 C12B', ' a3f9-c12b ', 'https://leavelater.amplify.app/c/a3f9c12b', 'leavelater.amplify.app/c/A3F9C12B#gate-77']) {
    assert.equal(clinicCode(typed), 'a3f9c12b')
  }
  for (const wrong of ['', '  ', 'hope clinic!', '../staff', 'https://example.com/']) assert.equal(clinicCode(wrong), '')
  assert.equal(readable('a3f9c12b'), 'a3f9 c12b')
  assert.equal(readable('hope'), 'hope')
})

test('searching the list: by parts of the name, by the code, and my own clinics first', () => {
  const list = [['Ádé Clinic', 'aaaa1111'], ['Hope Clinic Ikeja', 'bbbb2222'], ['New Hope', 'cccc3333']].map(([name, code]) => ({ name, code, state: 'open', waiting: 0 }))
  const names = (typed, known) => matching(list, typed, known).map((c) => c.name)
  assert.deepEqual(names(''), ['Ádé Clinic', 'Hope Clinic Ikeja', 'New Hope'])
  assert.deepEqual(names('HOPE'), ['Hope Clinic Ikeja', 'New Hope'])
  assert.deepEqual(names('ikeja hope'), ['Hope Clinic Ikeja'])
  assert.deepEqual(names('ade'), ['Ádé Clinic'])
  assert.deepEqual(names('CCCC 3333'), ['New Hope'])
  assert.deepEqual(names('nothing'), [])
  assert.equal(names('', ['cccc3333'])[0], 'New Hope')
})
