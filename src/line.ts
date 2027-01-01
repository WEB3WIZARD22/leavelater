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
  now: string
}
export type Ticket = { number: number; status: 'home' | 'here' | 'inside' | 'done' | 'closed' | 'returned'; missed: number }

/** How many people are before this number. Everybody in the line counts, also the people who are still at home. */
export function before(line: Line, number: number): number {
  const place = line.waiting.findIndex((w) => w.number === number)
  return place < 0 ? 0 : place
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
