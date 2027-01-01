/** What a patient types: the code from the poster, with or without a space, or the whole link of the clinic. */
export function clinicCode(typed: string): string {
  const link = /\/c\/([0-9a-z]+)/i.exec(typed)?.[1]
  const code = (link ?? typed.replace(/[\s-]/g, '')).toLowerCase()
  return /^[0-9a-z]+$/.test(code) ? code : ''
}

/** "a3f9c12b" is easier to read and to type as "a3f9 c12b". */
export const readable = (code: string) => code.replace(/(.{4})(?=.)/g, '$1 ')
