// The demo, and the time to leave home. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hereBefore, leaveAt, minutesEach, statusNow } from '../src/line.ts'
import { news } from '../src/messages.ts'
import { arrive, asLine, asTicket, newMorning, pass, takeNumber } from '../src/morning.ts'

const until = (m, good) => { for (let i = 0; i < 300 && !good(m); i++) m = pass(m); assert.ok(good(m), `minute ${m.minute}`); return m }
const status = (m) => statusNow(asLine(m), asTicket(m))

test('the demo: you leave, you arrive, and you go in', () => {
  let m = takeNumber(newMorning())
  const now = () => Date.parse(asLine(m).now)
  m = until(m, (x) => leaveAt(asLine(x), 14, 30, Date.parse(asLine(x).now)) <= Date.parse(asLine(x).now))
  assert.ok(m.minute > 20, `you can stay at home first (${m.minute})`)
  const left = m.minute
  m = until(m, (x) => x.minute >= left + 30)
  assert.equal(status(m), 'home', 'nobody is called while they travel')
  m = until(arrive(m, 14), (x) => x.inside === 14)
  assert.ok(m.calledAt - m.arrivedAt < 45, `a short wait at the clinic (${m.calledAt - m.arrivedAt})`)
  const kinds = m.record.map((r) => `${r.kind} ${r.number} ${r.reason}`)
  for (const event of ['forward 17 urgent', 'back 5 late', 'back 8 missed']) assert.ok(kinds.includes(event), event)
  assert.ok(now() > 0)
})

test('the demo: everybody who came is called once, and number 10 never comes', () => {
  let m = until(arrive(takeNumber(newMorning()), 14), (x) => x.inside === null && x.minute > 100)
  assert.deepEqual(m.waiting.map((p) => p.number), [10])
  assert.equal(m.seen, 17)
})

const line = (more) => ({ minutes: 8, inside: 1, record: [], waiting: Array.from({ length: 11 }, (_, i) => ({ number: i + 2, here: i < 4 })), ...more })

test('the time to leave: the trip and some spare time are taken off', () => {
  // 10 people before number 12, 80 minutes, of which 60 are counted. 60 - 30 for the trip - 10 to spare = 20,
  // and a little later because the turn is still far away.
  assert.equal(Math.round(leaveAt(line(), 12, 30, 0) / 60_000), 23)
  assert.ok(leaveAt(line(), 3, 30, 0) < 0)
  assert.equal(hereBefore(line(), 12), 4)
})

test('the time to leave stays calm: it never goes back by more than a few minutes', () => {
  let m = takeNumber(newMorning()), latest = 0
  for (let i = 0; i < 25; i++) {
    const shown = leaveAt(asLine(m), 14, 30, Date.parse(asLine(m).now)) / 60_000
    if (latest) assert.ok(shown > latest - 3, `minute ${i}: ${shown - latest}`)
    latest = Math.max(latest, shown)
    m = pass(m)
  }
})

test('messages: one for each new thing to do', () => {
  const at = (more) => ({ clinic: 'Test', now: '2027-01-04T08:00:00Z', calledAt: null, ...line(more) })
  const mine = (number) => ({ number, status: 'home', missed: 0 })
  assert.equal(news(at(), mine(12), 30), null)
  assert.equal(news(at(), mine(12), 60).key, 'leave')
  assert.equal(news(at(), mine(12), 0), null, 'no trip, no message')
  assert.equal(news(at(), mine(2), 30).key, 'next')
  assert.equal(news(at({ inside: 2, waiting: [] }), mine(2), 30).title, 'It’s your turn. Please go in.')
  assert.equal(news(at({ waiting: [], shifted: [12], movedTo: '2027-01-05' }), mine(12), 30).title, 'Your visit moved to Tuesday 5 January')
  assert.equal(news(at({ pausedUntil: '2027-01-04T13:00:00Z', timezone: 'Africa/Lagos' }), mine(12), 30).title.toLowerCase(), 'the line goes on at 2:00 pm')
})

test('the real speed of today counts, but a strange day cannot make it nonsense', () => {
  assert.equal(minutesEach(line({ pace: 12 })), 12)
  assert.equal(minutesEach(line({ pace: 0 })), 8)
  assert.equal(minutesEach(line({ pace: 0.1 })), 8 / 3)
  assert.equal(minutesEach(line({ pace: 300 })), 24)
})
