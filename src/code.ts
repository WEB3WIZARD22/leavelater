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
