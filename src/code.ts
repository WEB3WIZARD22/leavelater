import { dayName, type Line } from './line.ts'

/** The link inside the code on a patient's ticket. The desk scans it, in the page or with the camera of a phone. "day": only for a number of a later day. */
export const ticketLink = (origin: string, clinic: string, number: number, check: number, day?: string) =>
  `${origin}/staff#n-${clinic}-${number}-${check}${day ? `-${day}` : ''}`

export function readTicket(text: string): { clinic: string; number: number; check: number; day?: string } | null {
  const [, clinic, number, check, day] = /#n-([0-9a-z]+)-(\d{1,3})-(\d{4})(?:-(\d{4}-\d\d-\d\d))?$/i.exec(text.trim()) ?? []
  return clinic ? { clinic: clinic.toLowerCase(), number: Number(number), check: Number(check), ...(day && { day }) } : null
}

export type Verdict = { good: boolean; title: string; text: string; arrived?: number } // arrived: tell the line that this number is here

/** Does this ticket really belong to a number of today's line? "checks" are the secret codes that only the desk gets. */
export function judge(text: string, clinic: string, line: Line, checks: Record<string, number>): Verdict {
  const ticket = readTicket(text)
  const no = (title: string, why: string): Verdict => ({ good: false, title, text: why })
  if (!ticket) return no('This is not a ticket', 'Please scan the code on the patient’s phone, below their number.')
  if (ticket.clinic !== clinic) return no('This is for another clinic', 'The number on this phone is not from your line.')
  if (ticket.day && line.day && ticket.day > line.day) return no(`This is for ${dayName(ticket.day)}`, `They are number ${ticket.number} on that day, not today.`)
  const right = (number: number) => checks[number] === ticket.check
  if (line.inside === ticket.number && right(ticket.number)) return { good: true, title: `Number ${ticket.number} is right`, text: 'It’s their turn. They can go in.' }
  // After a move to another day, an old page can still show the number of that day.
  const person = line.waiting.find((w) => (w.number === ticket.number || w.was === ticket.number) && right(w.number))
  if (!person) {
    return line.inside === ticket.number || line.waiting.some((w) => w.number === ticket.number)
      ? no(`This is not number ${ticket.number}`, 'The secret code is wrong. This number belongs to somebody else.')
      : no(`Number ${ticket.number} is not waiting`, 'It was used, closed or given back, or it is from another day.')
  }
  const ahead = line.waiting.filter((w) => w.here && w.number !== person.number).length
  const title = `Number ${person.number} is right`
  if (!person.here) return { good: true, title, text: 'They are in the line as “at the clinic” now.', arrived: person.number }
  const before = line.waiting.slice(0, line.waiting.indexOf(person)).filter((w) => w.here).length
  return { good: true, title, text: ahead && before ? `They are at the clinic. People before them: ${before}.` : 'They are next.' }
}

/** What a patient types: the code from the poster, with or without a space, or the whole link of the clinic. */
export function clinicCode(typed: string): string {
  const link = /\/c\/([0-9a-z]+)/i.exec(typed)?.[1]
  const code = (link ?? typed.replace(/[\s-]/g, '')).toLowerCase()
  return /^[0-9a-z]+$/.test(code) ? code : ''
}

/** "a3f9c12b" is easier to read and to type as "a3f9 c12b". */
export const readable = (code: string) => code.replace(/(.{4})(?=.)/g, '$1 ')

export type Listed = { name: string; code: string; state: 'open' | 'full' | 'closed' | 'unknown'; waiting: number }

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The clinics that fit what somebody types: every word must be in the name, or it is the code. Clinics of this phone come first. */
export function matching(clinics: Listed[], typed: string, known: string[] = []): Listed[] {
  const words = plain(typed).split(/\s+/).filter(Boolean)
  const code = clinicCode(typed)
  const fits = clinics.filter((c) => words.every((word) => plain(c.name).includes(word)) || (code.length >= 4 && c.code.startsWith(code)))
  const rank = (c: Listed) => (known.includes(c.code) ? 0 : 1)
  return fits.sort((a, b) => rank(a) - rank(b))
}
