// What the line says, in plain words. No screen code here, so the tests can read it.

export type Entry = { at: string; kind: string; number: number | null; reason: string | null }
export type Waiting = { number: number; here: boolean }
export type Line = {
  clinic: string
  code: string
  timezone: string
  day: string | null // null: the clinic has not opened a line today
  size: number
  minutes: number
  keptOpen: boolean
  stopped: boolean
  full: boolean
  inside: number | null
  waiting: Waiting[]
  seen: number
  moved: number
  record: Entry[]
  calledAt?: string | null // since when the person inside is there
  pace?: number | null // how many minutes a visit really takes today
  now: string
}
export type Ticket = { number: number; status: 'home' | 'here' | 'inside' | 'done' | 'closed' | 'returned'; missed: number }

/** How many people are before this number. Everybody in the line counts, also the people who are still at home. */
export function before(line: Line, number: number): number {
  const place = line.waiting.findIndex((w) => w.number === number)
  return place < 0 ? 0 : place
}

/** How many of the people before this number are at the clinic already. */
export const hereBefore = (line: Line, number: number): number =>
  line.waiting.slice(0, before(line, number)).filter((w) => w.here).length

/** Minutes for one visit: measured today, or the clinic's own guess. A strange day can't make the page promise nonsense. */
export function minutesEach(line: Line): number {
  if (!line.pace) return line.minutes
  return Math.min(Math.max(line.pace, line.minutes / 3, 1), line.minutes * 3)
}

/** Minutes until `people` more visits are over, and the one that goes on now. */
export function waitFor(line: Line, people: number): number {
  const each = minutesEach(line)
  const spent = line.inside !== null && line.calledAt ? (Date.parse(line.now) - Date.parse(line.calledAt)) / 60_000 : each
  return people * each + Math.max(0, each - spent)
}

/**
 * When to leave home, in milliseconds. Some people before you may not come, and then the line is faster.
 * So we count only three quarters of the wait and add 10 spare minutes.
 */
export function leaveAt(line: Line, number: number, trip: number, now: number): number {
  const wait = waitFor(line, before(line, number))
  return now + (wait * 0.75 - trip - 10) * 60_000
}

/** The public line is newer than what the phone remembers about its own number, so it wins. */
export function statusNow(line: Line, ticket: Ticket): Ticket['status'] {
  if (line.inside === ticket.number) return 'inside'
  const waiting = line.waiting.find((w) => w.number === ticket.number)
  if (waiting) return waiting.here ? 'here' : 'home'
  const closing = line.record.find((r) => r.number === ticket.number && (r.kind === 'closed' || r.kind === 'returned'))
  if (closing) return closing.kind as 'closed' | 'returned'
  return 'done'
}

export function howLong(minutes: number): string {
  if (minutes < 1) return 'a moment'
  const rounded = minutes < 10 ? Math.round(minutes) : Math.round(minutes / 5) * 5
  if (rounded < 60) return rounded === 1 ? '1 minute' : `${rounded} minutes`
  const hours = Math.floor(rounded / 60)
  const rest = rounded % 60
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}${rest ? ` ${rest} minutes` : ''}`
}

export const people = (count: number): string => (count === 1 ? '1 person' : `${count} people`)

export function clock(at: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: timezone })
    .format(new Date(at))
}

const reasons: Record<string, string> = {
  urgent: 'urgent care',
  late: 'came late',
  missed: 'did not come when called',
  mistake: 'correcting a mistake',
}

/** Why somebody is not at the place of their number: shown on the ticket in the line. */
export function moveOf(line: Line, number: number): string {
  const move = line.record.find((r) => r.number === number && (r.kind === 'forward' || r.kind === 'back'))
  if (!move) return ''
  const where = move.kind === 'back' ? 'Moved back' : move.reason === 'urgent' ? 'Moved to the front' : 'Moved forward'
  return move.reason && reasons[move.reason] ? `${where}: ${reasons[move.reason]}` : where
}

/** One line of the honest record. */
export function sentence({ kind, number, reason }: Entry): string {
  const because = reason && reasons[reason] ? ` Reason: ${reasons[reason]}.` : ''
  switch (kind) {
    case 'forward': return `Number ${number} moved ${reason === 'urgent' ? 'to the front' : 'forward'}.${because}`
    case 'back': return `Number ${number} moved back.${because}`
    case 'missed': return `Number ${number} was called and did not come.`
    case 'closed': return `Number ${number} is closed. It was called twice and did not come.`
    case 'reopened': return `Number ${number} is back in the line.${because}`
    case 'desk': return `Number ${number} was given at the desk, to somebody who came in person.`
    case 'returned': return `Number ${number} was given back.`
    case 'opened': return 'The numbers kept for the desk are now open to everybody.'
    case 'stopped': return 'The clinic stopped giving new numbers.'
    case 'restarted': return 'The clinic gives new numbers again.'
    default: return 'The line changed.'
  }
}

/** How long to wait before asking for news. Often when it matters, rarely when it doesn't: the free plan has a limit. */
export function nextLook(line: Line | null, ticket: Ticket | null): number {
  if (!line?.day || !ticket) return 30_000
  const status = statusNow(line, ticket)
  if (status === 'inside') return 20_000
  if (status !== 'home' && status !== 'here') return 120_000
  const ahead = before(line, ticket.number)
  return ahead <= 3 ? 10_000 : ahead <= 10 ? 20_000 : 45_000
}

/** What to tell people when the database says no. */
export function problem(message: string): string {
  const words: Record<string, string> = {
    busy: 'Many people are asking at the same moment. Please try again.',
    no_numbers_left: 'All numbers for today are gone.',
    no_line_today: 'This clinic has not opened its line today.',
    no_such_clinic: 'We can’t find this clinic. Please check the link.',
    wrong_gate_code: 'This is not the gate code of this clinic. Please scan the poster at the gate again.',
    no_such_number: 'Nobody has this number today.',
    not_waiting: 'This number is not waiting any more.',
    no_number_yet: 'You don’t have a number yet.',
  }
  return words[message] ?? 'We can’t reach the clinic’s line. Check your internet and try again.'
}
