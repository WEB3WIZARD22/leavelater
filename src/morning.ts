// "Try a busy morning": an invented clinic and invented patients. Nothing here touches the database.
// It follows the same rules as migrations/, in a small form, so that the visitor sees what really happens.

import type { Entry, Line, Ticket } from './line'

type Person = { number: number; place: number; here: boolean; comes: number | null } // comes: minutes after 8:00
export type Morning = {
  minute: number // minutes after 8:00
  inside: number | null
  until: number // when the person inside is finished
  waiting: Person[]
  calledPlace: number
  missed: number[]
  seen: number
  record: Entry[]
  happened: string[] // events of the story that are over
  mine: number | null
  arrivedAt: number | null
  calledAt: number | null
}

export const PACE = 8
const start = Date.parse('2027-01-04T07:00:00Z') // 8:00 AM in Lagos
const at = (minute: number) => new Date(start + minute * 60_000).toISOString()

// Number 5 comes late, number 10 never comes, and number 8 leaves the room before being called.
const arrivals: [number, number | null][] = [
  [1, 0], [2, 0], [3, 0], [4, 2], [5, 46], [6, 5], [7, 20], [8, 25], [9, 12], [10, null], [11, 40], [12, 30], [13, 55],
]

export function newMorning(): Morning {
  return {
    minute: 0, inside: null, until: 0, calledPlace: 0, missed: [], seen: 0, happened: [], mine: null, arrivedAt: null, calledAt: null,
    waiting: arrivals.map(([number, comes]) => ({ number, place: number, here: comes === 0, comes })),
    record: [3, 6, 9, 12].map((number): Entry => ({ at: at(0), kind: 'desk', number, reason: null })).reverse(),
  }
}

export function takeNumber(m: Morning): Morning {
  const after = [16, 17, 19, 20].map((number): Person => ({ number, place: number, here: false, comes: number * 5 }))
  return { ...m, mine: 14, waiting: [...m.waiting, { number: 14, place: 14, here: false, comes: null }, ...after] }
}

const sorted = (people: Person[]) => [...people].sort((a, b) => a.place - b.place)
const write = (m: Morning, kind: string, number: number, reason: string | null): Morning =>
  ({ ...m, record: [{ at: at(m.minute), kind, number, reason }, ...m.record] })

/** The place behind the next 3 people who are at the clinic. */
function backThree(m: Morning, person: Person): number {
  const ahead = sorted(m.waiting).filter((p) => p.here && p.number !== person.number).slice(0, 3)
  const last = ahead.at(-1)
  if (!last || last.place < person.place) return person.place
  const next = sorted(m.waiting).find((p) => p.place > last.place)
  return (last.place + (next?.place ?? last.place + 1)) / 2
}

export function arrive(m: Morning, number: number): Morning {
  const person = m.waiting.find((p) => p.number === number)
  if (!person || person.here) return m
  const late = person.place < m.calledPlace
  const place = late ? backThree(m, person) : person.place
  const moved = { ...m, waiting: m.waiting.map((p) => (p.number === number ? { ...p, here: true, place } : p)),
    arrivedAt: number === m.mine ? m.minute : m.arrivedAt }
  return place > person.place ? write(moved, 'back', number, 'late') : moved
}

function callNext(m: Morning): Morning {
  const done = m.inside === null ? m : { ...m, inside: null, seen: m.seen + 1 }
  const next = sorted(done.waiting).find((p) => p.here)
  if (!next) return done
  return { ...done, inside: next.number, until: m.minute + PACE, calledPlace: Math.max(m.calledPlace, next.place),
    calledAt: next.number === m.mine ? m.minute : m.calledAt, waiting: done.waiting.filter((p) => p.number !== next.number) }
}

/** One minute of the morning. */
export function pass(before: Morning): Morning {
  let m: Morning = { ...before, minute: before.minute + 1 }
  for (const p of m.waiting) if (!p.here && p.comes !== null && p.comes <= m.minute) m = arrive(m, p.number)

  if (m.inside === 8 && !m.missed.includes(8) && m.minute > m.until - PACE + 1) {
    const eight: Person = { number: 8, place: m.calledPlace, here: true, comes: null }
    const place = backThree(m, eight)
    m = write({ ...m, inside: null, missed: [8], waiting: [...m.waiting, { ...eight, place }] }, 'back', 8, 'missed')
    return callNext(m)
  }
  if (m.minute >= 12 && !m.happened.includes('urgent')) {
    m = write({ ...m, happened: [...m.happened, 'urgent'],
      waiting: m.waiting.map((p) => (p.number === 17 ? { ...p, here: true, place: 0.5 } : p)) }, 'forward', 17, 'urgent')
  }
  return m.inside === null || m.minute >= m.until ? callNext(m) : m
}

export function asLine(m: Morning): Line {
  return {
    clinic: 'Hope Clinic (invented)', code: 'demo', timezone: 'Africa/Lagos', day: '2027-01-04', size: 40, minutes: PACE,
    keptOpen: false, stopped: false, full: false, inside: m.inside, seen: m.seen, pace: m.seen >= 3 ? PACE : null,
    waiting: sorted(m.waiting).map(({ number, here }) => ({ number, here })),
    moved: m.record.filter((r) => r.kind === 'back' || r.kind === 'forward').length, record: m.record, now: at(m.minute),
    calledAt: m.inside === null ? null : at(m.until - PACE),
  }
}

export const asTicket = (m: Morning): Ticket | null => (m.mine === null ? null : { number: m.mine, status: 'home', missed: 0, check: 4821 })
