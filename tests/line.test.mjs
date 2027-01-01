// The words and numbers on the patient's page. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { about, before, beThereAt, clock, dayName, goesOn, howLong, leaveAt, nextLook, sentence, statusNow, turnAt, waitFor } from '../src/line.ts'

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

test('the page says when to be at the clinic, and when the turn is', () => {
  const now = Date.parse('2027-01-02T08:00:00Z')
  const long = line({ now: '2027-01-02T08:00:00Z', waiting: Array.from({ length: 11 }, (_, i) => ({ number: i + 3, here: true })) })
  assert.equal(about(turnAt(long, 13, now), 'Africa/Lagos').toLowerCase(), '10:20 am') // 10 people: 80 minutes
  assert.equal(about(beThereAt(long, 13, 0, now), 'Africa/Lagos').toLowerCase(), '9:55 am')
  assert.equal(beThereAt(long, 13, 30, now) - leaveAt(long, 13, 30, now), 30 * 60_000)
})

test('nobody is told to be at the clinic hours too early, also in a very long line', () => {
  // Half an hour is normal. A longer wait needs more spare time, because some people may not come.
  for (const people of [5, 10, 20, 40, 60]) {
    const long = line({ now: '2027-01-02T08:00:00Z', waiting: Array.from({ length: people + 1 }, (_, i) => ({ number: i + 3, here: true })) })
    for (const trip of [0, 30, 60]) {
      const early = (turnAt(long, people + 3, 0) - beThereAt(long, people + 3, trip, 0)) / 60_000
      if (leaveAt(long, people + 3, trip, 0) > 0) assert.ok(early >= 10 && early <= 35 + people * 8 * 0.15, `${people} people, trip ${trip}: ${early} minutes early`)
    }
  }
})

test('a break counts in full', () => {
  const paused = line({ now: '2027-01-02T08:00:00Z', pausedUntil: '2027-01-02T10:00:00Z' })
  assert.equal(waitFor(paused, 2), 120 + 16)
  assert.equal(leaveAt(paused, 4, 30, 0) / 60_000, 80)
  assert.equal(goesOn(line({ now: '2027-01-02T10:00:01Z', pausedUntil: '2027-01-02T10:00:00Z' })), null)
})

test('another day, in plain words', () => {
  assert.equal(dayName('2027-01-04'), 'Monday 4 January')
  assert.equal(statusNow(line({ shifted: [7] }), ticket(7)), 'moved')
  assert.equal(sentence({ kind: 'moved_day', number: null, reason: null, day: '2027-01-04', people: 17 }),
    'The clinic could not see everybody. 17 people moved to Monday 4 January, in the same order.')
  assert.equal(sentence({ kind: 'paused', number: null, reason: null, until: '2027-01-02T13:00:00Z' }, 'Africa/Lagos').toLowerCase(),
    'the clinic has a break. the line goes on at 2:00 pm.')
})
