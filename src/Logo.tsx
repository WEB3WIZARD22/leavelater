/** A house that is also a queue ticket: wait at home. The clock hands say "leave later", and they make the letter L. */
export function Logo({ href }: { href?: string }) {
  const inside = <>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <mask id="hands"><path fill="#fff" d="M0 0h64v64H0z" /><path d="M32 21v15l10 6.500" fill="none" stroke="#000" strokeWidth="6.500" strokeLinecap="round" strokeLinejoin="round" /></mask>
      <path mask="url(#hands)" fill="currentColor" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" d="M32 4 58 25V60H54a6 6 0 0 0-12 0H38a6 6 0 0 0-12 0H22a6 6 0 0 0-12 0H6V25Z" />
    </svg>
    LeaveLater
  </>
  return href ? <a className="logo" href={href}>{inside}</a> : <p className="logo">{inside}</p>
}
