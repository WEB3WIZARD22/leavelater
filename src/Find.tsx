import { useEffect, useState } from 'react'

import { call } from './call'
import { clinicCode, matching, readable, type Listed } from './code'
import { people, problem, type Line } from './line'
import { visited } from './phone'
import { Sheet, Trouble, useForm } from './Sheet'
import { backend, reasonOf } from './useLine'

const FEW = 8

/** For a patient who opened the front page and not the clinic's own link: find the clinic and press it. */
export function Find() {
  const [known] = useState(() => visited().map(({ code }) => code))
  const [clinics, setClinics] = useState<Listed[] | null>(null)
  const [typed, setTyped] = useState('')
  const [all, setAll] = useState(false)
  const [lost, setLost] = useState('')

  useEffect(() => {
    call<Listed[]>(backend, 'list_clinics').then(setClinics, (error) => {
      setLost(problem(reasonOf(error)))
      setClinics(visited().map(({ code, name }) => ({ code, name, state: 'unknown', waiting: 0 })))
    })
  }, [])

  const found = matching(clinics ?? [], typed, known)
  const shown = all ? found : found.slice(0, FEW)
  // Somebody can also type the code from the poster. That works for a clinic that is not in the list too.
  const { busy, trouble, submit } = useForm(async () => {
    const code = found.length === 1 ? found[0].code : clinicCode(typed)
    const line = code && await call<Line | null>(backend, 'get_line', { clinic_code: code })
    if (!line) return 'We can’t find this clinic. Please check the name or the code.'
    location.href = `/c/${code}`
  })
  const twice = (name: string) => found.filter((c) => c.name.toLowerCase() === name.toLowerCase()).length > 1

  return (
    <Sheet title="Choose your clinic" stub={['Your number', '?']}>
      <form onSubmit={submit} role="search">
        <label>Search by name or code<input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" /></label>
        {clinics && found.length === 0 && typed.trim() && <button disabled={busy}>{busy ? 'One moment…' : 'Search with this code'}</button>}
        <Trouble text={trouble || lost} />
      </form>
      {!clinics && <p>Opening the list…</p>}
      {shown.length > 0 && (
        <ul className="clinic-list">
          {shown.map(({ code, name, state, waiting }) => (
            <li key={code}><a href={`/c/${code}`} className={state}>
              <b>{name}{twice(name) && <small> {readable(code)}</small>}</b>
              <span>{{ open: waiting === 0 ? 'Open, nobody is waiting' : `Open, ${people(waiting)} waiting`, full: 'No more numbers today', closed: 'Not open today', unknown: '' }[state]}</span>
            </a></li>
          ))}
        </ul>
      )}
      {found.length > shown.length && <button className="plain" onClick={() => setAll(true)}>Show all {found.length} clinics</button>}
      {clinics?.length === 0 && !lost && <p>No clinic is in the list yet.</p>}
      <a className="text-link" href="/demo">Just looking? See an example</a>
    </Sheet>
  )
}
