// The words and numbers on the patient's page. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { before, clock, howLong, nextLook, sentence, statusNow } from '../src/line.ts'

const line = (more = {}) => ({
  day: '2027-01-02', inside: 2, minutes: 8, record: [],
  waiting: [{ number: 4, here: true }, { number: 5, here: false }, { number: 1, here: true }], ...more,
})
const ticket = (number) => ({ number, status: 'home', missed: 0 })

test('people before me: the order of the line counts, not the number', () => {
  assert.equal(before(line(), 4), 0)
  assert.equal(before(line(), 1), 2)
})

test('the status comes from the public line', () => {
  assert.equal(statusNow(line(), ticket(2)), 'inside')
  assert.equal(statusNow(line(), ticket(1)), 'here')
  assert.equal(statusNow(line(), ticket(5)), 'home')
  assert.equal(statusNow(line(), ticket(7)), 'done')
  assert.equal(statusNow(line({ record: [{ kind: 'closed', number: 7 }] }), ticket(7)), 'closed')
})

test('times are easy to read', () => {
  assert.deepEqual([0, 1, 8, 24, 60, 88, 125].map(howLong),
    ['a moment', '1 minute', '8 minutes', '25 minutes', '1 hour', '1 hour 30 minutes', '2 hours 5 minutes'])
  assert.equal(clock('2027-01-02T08:12:00Z', 'Africa/Lagos').toLowerCase(), '9:12 am')
})

test('the record is written in plain words', () => {
  assert.equal(sentence({ kind: 'forward', number: 31, reason: 'urgent' }), 'Number 31 moved to the front. Reason: urgent care.')
  assert.equal(sentence({ kind: 'back', number: 1, reason: 'late' }), 'Number 1 moved back. Reason: came late.')
})

test('the page asks for news more often when your turn is near', () => {
  const far = line({ waiting: Array.from({ length: 20 }, (_, i) => ({ number: i + 3, here: true })) })
  assert.ok(nextLook(far, ticket(22)) > nextLook(far, ticket(4)))
  assert.ok(nextLook(line(), ticket(99)) >= 60_000)
})
