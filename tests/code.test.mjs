import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicCode, judge, matching, readable, readTicket, ticketLink } from '../src/code.ts'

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

test('the desk scans a ticket: only the right secret code is good', () => {
  const line = { inside: 1, waiting: [{ number: 2, here: true }, { number: 4, here: true }, { number: 5, here: false }, { number: 7, here: false, was: 20 }] }
  const checks = { 1: 1111, 2: 2222, 4: 4444, 5: 5555, 7: 7777 }
  const scan = (number, check, clinic = 'hope') => judge(ticketLink('https://x.test', clinic, number, check), 'hope', line, checks)
  assert.deepEqual(readTicket('https://x.test/staff#n-HOPE-14-4821'), { clinic: 'hope', number: 14, check: 4821 })
  assert.match(scan(1, 1111).text, /can go in/)
  assert.match(scan(2, 2222).text, /next/)
  assert.match(scan(4, 4444).text, /before them: 1/)
  assert.deepEqual([scan(5, 5555).good, scan(5, 5555).arrived], [true, 5])
  assert.equal(scan(20, 7777).arrived, 7, 'the old number of another day, with the right code')
  for (const wrong of [scan(1, 2222), scan(2, 1111), scan(5, 5554)]) { assert.equal(wrong.good, false); assert.match(wrong.text, /somebody else/); assert.equal(wrong.arrived, undefined) }
  assert.match(scan(9, 1234).title, /not waiting/)
  assert.match(scan(2, 2222, 'mercy').title, /another clinic/)
  for (const text of ['', 'https://example.com', 'https://x.test/c/hope#gate-abc', '#n-hope-2-22222']) assert.equal(judge(text, 'hope', line, checks).title, 'This is not a ticket')
})

test('a ticket for a later day is good on that day, and not before', () => {
  const ticket = ticketLink('https://x.test', 'hope', 1, 2146, '2027-01-03')
  const on = (day, waiting) => judge(ticket, 'hope', { day, inside: null, waiting }, { 1: waiting[0]?.was ? 2146 : 9999 })
  const early = on('2027-01-02', [{ number: 1, here: false }])
  assert.deepEqual([early.good, early.arrived], [false, undefined])
  assert.match(early.title, /for Sunday 3 January/)
  const then = on('2027-01-03', [{ number: 1, here: false, was: 1 }])
  assert.deepEqual([then.good, then.arrived], [true, 1])
})
