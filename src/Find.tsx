import { useState } from 'react'

import { call } from './call'
import { clinicCode } from './code'
import type { Line } from './line'
import { visited } from './phone'
import { Sheet, Trouble, useForm } from './Sheet'
import { backend } from './useLine'

/** For a patient who opened the front page and not the clinic's own link. */
export function Find() {
  const [known] = useState(visited)
  const { busy, trouble, submit } = useForm(async (form) => {
    const code = clinicCode(String(form.get('code')))
    const line = code && await call<Line | null>(backend, 'get_line', { clinic_code: code })
    if (!line) return 'We can’t find this clinic. Please check the code.'
    location.href = `/c/${code}`
  })
  return (
    <Sheet title="Which clinic?" stub={['Your number', '?']}>
      {known.length > 0 && <div className="known">{known.map(({ code, name }) => <a key={code} className="button second" href={`/c/${code}`}>{name}</a>)}</div>}
      <form onSubmit={submit}>
        <label>Clinic code<input name="code" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="where" required /></label>
        <p id="where" className="small">It is on the poster at the clinic, and in the link that the clinic sent you.</p>
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'One moment…' : 'Open the line'}</button>
      </form>
      <div className="links"><p className="small">You don’t need an account.</p><a className="text-link" href="/demo">No code? See an example</a></div>
    </Sheet>
  )
}
