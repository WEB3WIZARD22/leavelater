import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { call } from './call'
import { moveOf, problem, type Line } from './line'
import { Message, TheRecord } from './Patient'
import { Poster } from './Poster'
import { ask, enter, forgot, leave, links, newPassword, signedIn, type Clinic } from './clinic'
import { Logo } from './Logo'
import { readable } from './code'
import { Sheet, Trouble, useForm } from './Sheet'
import { Strip, type Row } from './Strip'
import { backend, reasonOf } from './useLine'

type Where = 'checking' | 'offline' | 'out' | 'no-clinic' | 'in'

/** The page for the clinic: sign in once, open the line in the morning, press Next all day. */
export default function Staff({ page }: { page: string }) {
  const [where, setWhere] = useState<Where>('checking')
  const [clinic, setClinic] = useState<Clinic | null>(null)

  const start = useCallback(async () => {
    setWhere('checking')
    try {
      if (!(await signedIn())) return setWhere('out')
      const mine = await ask<Clinic | null>('my_clinic')
      setClinic(mine)
      setWhere(mine ? 'in' : 'no-clinic')
    } catch { setWhere('offline') }
  }, [])
  useEffect(() => { void start() }, [start])

  if (page === 'password') return <NewPassword />
  if (where === 'checking') return <Message title="Opening…" />
  if (where === 'offline') return <Message title="No internet"><button onClick={() => void start()}>Try again</button></Message>
  if (where === 'out') return <SignIn onDone={start} />
  if (where === 'no-clinic' || !clinic) return <NameClinic onDone={start} />
  return page === 'poster' ? <Poster clinic={clinic} /> : <Desk clinic={clinic} onLeave={start} />
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [fresh, setFresh] = useState(false)
  const [lost, setLost] = useState(false)
  const { busy, trouble, submit } = useForm(async (form) => {
    const wrong = await enter(String(form.get('email')), String(form.get('password')), fresh)
    if (wrong) return wrong
    onDone()
  })
  if (lost) return <Forgot onBack={() => setLost(false)} />
  return (
    <Sheet title={fresh ? 'Open a line for your clinic' : 'Sign in to your clinic'}>
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <Password name="password" fresh={fresh} />
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'One moment…' : fresh ? 'Make my free account' : 'Sign in'}</button>
      </form>
      {!fresh && <button className="plain" onClick={() => setLost(true)}>I forgot my password</button>}
      <div className="other">
        <p><b>{fresh ? 'Do you have an account?' : 'Is your clinic new here?'}</b></p>
        <button className="second" onClick={() => setFresh(!fresh)}>{fresh ? 'Sign in' : 'Make a free account'}</button>
        <p className="small">Patients don’t need an account. <a className="together" href="/number">I’m a patient</a></p>
      </div>
    </Sheet>
  )
}

/** The person decides if the password can be seen while typing. */
function Password({ name, fresh }: { name: string; fresh: boolean }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="field">
      <label htmlFor={name}>{fresh ? 'New password' : 'Password'}</label>
      <div className="secret">
        <input id={name} name={name} type={shown ? 'text' : 'password'} minLength={8} required autoCapitalize="none" autoCorrect="off"
          spellCheck={false} autoComplete={fresh ? 'new-password' : 'current-password'} />
        <button type="button" aria-controls={name} aria-label={shown ? 'Hide the password' : 'Show the password'} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
      </div>
      {fresh && <p className="small">At least 8 characters. Write it down somewhere safe.</p>}
    </div>
  )
}

function Forgot({ onBack }: { onBack: () => void }) {
  const [sent, setSent] = useState('')
  const { busy, trouble, submit } = useForm(async (form) => {
    const email = String(form.get('email'))
    const wrong = await forgot(email)
    if (wrong) return wrong
    setSent(email)
  })
  if (sent) {
    return (
      <Sheet title="Look in your email">
        <p>If {sent} has an account, we sent a link to choose a new password. It can take a minute. Please look in the spam folder too.</p>
        <button onClick={onBack}>Back to sign in</button>
      </Sheet>
    )
  }
  return (
    <Sheet title="Choose a new password">
      <form onSubmit={submit}>
        <p>Write the email of your account. We send you a link.</p>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'One moment…' : 'Send me the link'}</button>
      </form>
      <button className="plain" onClick={onBack}>Back to sign in</button>
    </Sheet>
  )
}

/** The page behind the link in the email. */
function NewPassword() {
  const [token] = useState(() => new URLSearchParams(location.search).get('token') ?? '')
  const [done, setDone] = useState(false)
  // The link works only once, and it should not stay in the address bar.
  useEffect(() => { history.replaceState(null, '', location.pathname) }, [])
  const { busy, trouble, submit } = useForm(async (form) => {
    const wrong = await newPassword(token, String(form.get('fresh')))
    if (wrong) return wrong
    setDone(true)
  })
  const back = <a className="button" href="/staff">Go to sign in</a>
  if (done) return <Sheet title="Your password is changed">{back}</Sheet>
  if (!token) return <Sheet title="This link doesn’t work"><p>It is too old, or it was used already. Press “I forgot my password” to get a new one.</p>{back}</Sheet>
  return (
    <Sheet title="Choose a new password">
      <form onSubmit={submit}>
        <Password name="fresh" fresh />
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'One moment…' : 'Save the new password'}</button>
      </form>
    </Sheet>
  )
}

/** Always at the same place, because many people use the same phone or computer at a reception. */
function LogOut({ onLeave }: { onLeave: () => void }) {
  const [sure, setSure] = useState(false)
  const { busy, trouble, submit } = useForm(async () => {
    const wrong = await leave()
    if (wrong) return wrong
    onLeave()
  })
  return <>
    <button className="plain" onClick={() => setSure(true)}>Log out</button>
    {sure && (
      <Box onClose={() => setSure(false)}>
        <h2>Log out?</h2>
        <p>The line goes on, and patients keep their numbers. To come back, you need your email and password.</p>
        <form onSubmit={submit}>
          <Trouble text={trouble} />
          <button autoFocus disabled={busy}>{busy ? 'One moment…' : 'Log out'}</button>
          <button type="button" className="plain" onClick={() => setSure(false)}>Cancel</button>
        </form>
      </Box>
    )}
  </>
}

function NameClinic({ onDone }: { onDone: () => void }) {
  const { busy, trouble, submit } = useForm(async (form) => {
    await ask('create_clinic', { name: String(form.get('name')).trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    onDone()
  })
  return (
    <Sheet title="What is the name of your clinic?">
      <form onSubmit={submit}>
        <label>Name<input name="name" minLength={2} maxLength={80} autoComplete="organization" required /></label>
        <p className="small">Patients see this name on their phones.</p>
        <Trouble text={trouble} />
        <button disabled={busy}>Save</button>
      </form>
      <LogOut onLeave={onDone} />
    </Sheet>
  )
}

function Desk({ clinic, onLeave }: { clinic: Clinic; onLeave: () => void }) {
  const [line, setLine] = useState<Line | null>(null)
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const [trouble, setTrouble] = useState('')
  const [moving, setMoving] = useState<number | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [paper, setPaper] = useState<number | null>(null)
  const pressing = useRef(false)
  useEffect(() => { document.title = `Desk · ${clinic.name}` })

  const look = useCallback(async () => {
    try {
      const next = await call<Line | null>(backend, 'get_line', { clinic_code: clinic.code })
      // An answer that was asked for before a button was pressed would show the old line again.
      if (!pressing.current) setLine(next)
      setOffline(false)
    } catch { setOffline(true) }
  }, [clinic.code])

  useEffect(() => {
    const round = () => { if (!document.hidden) void look() }
    round()
    const timer = setInterval(round, 15_000)
    document.addEventListener('visibilitychange', round)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', round) }
  }, [look])

  async function press(name: string, body: Record<string, unknown> = {}) {
    if (pressing.current) return null
    pressing.current = true
    setBusy(true)
    setTrouble('')
    try {
      const answer = await ask<Line | { number: number; line: Line }>(name, body)
      setLine('line' in answer ? answer.line : answer)
      return answer
    } catch (error) {
      setTrouble(problem(reasonOf(error)))
      return null
    } finally {
      pressing.current = false
      setBusy(false)
    }
  }

  if (!line) return offline ? <Message title="No internet"><button onClick={() => void look()}>Try again</button></Message> : <Message title="Opening the line…" />
  if (!line.day) return <OpenLine clinic={clinic} onLeave={onLeave} busy={busy} trouble={trouble} onOpen={(body) => void press('open_line', body)} />

  // In an empty line, the link and the poster matter most. So the settings start open then.
  const quietStart = line.inside === null && line.waiting.length === 0 && line.seen === 0
  const row = ({ number }: Line['waiting'][number], i: number): Row => ({
    number, look: i === 0 ? 'me' : 'here', text: i === 0 ? 'Next' : '', note: moveOf(line, number),
    extra: <button className="plain" disabled={busy} aria-label={`Move number ${number}`} onClick={() => setMoving(number)}>Move</button>,
  })
  const here = line.waiting.filter((w) => w.here)
  const absent = line.waiting.filter((w) => !w.here)
  return (
    <div className={`page is-desk${busy ? ' is-busy' : ''}`}>
      <header className="wide top desk">
        <div className="who"><Logo /><LogOut onLeave={onLeave} /></div>
        <div>
          <p className="clinic">{clinic.name}</p>
          {offline && <p className="note" role="status">No internet. This line may be old.</p>}
          <p aria-live="polite" className="now">{line.inside === null ? 'Nobody is inside' : <>Inside now <strong>{line.inside}</strong></>}</p>
        </div>
        <div className="press">
          <button className="next" disabled={busy || (here.length === 0 && line.inside === null)} data-off={here.length === 0 && line.inside === null ? '' : undefined} onClick={() => void press('next_number', { after: line.inside })}>
            {here.length > 0 ? `Next: ${here[0].number}` : line.inside !== null ? 'Finished' : 'Next'}
          </button>
          {line.inside !== null && <button className="second" disabled={busy} onClick={() => void press('not_here', { called: line.inside })}>Number {line.inside} did not come</button>}
          {here.length === 0 && <p>{line.inside === null ? 'Nobody is at the clinic yet.' : 'Nobody else is at the clinic yet.'}</p>}
          <Trouble text={trouble} />
        </div>
      </header>

      <main className="wide columns">
        <div className="side">
          <div className="give">
            <button disabled={busy || line.stopped} data-off={line.stopped ? '' : undefined} onClick={async () => {
              const answer = await press('desk_number')
              if (answer && 'number' in answer) setPaper(answer.number)
            }}>Give a number at the desk</button>
            <p className="small">For somebody who came without a phone.</p>
          </div>
          <section>
            <h2>At the clinic ({here.length})</h2>
            {here.length === 0 ? <p>Nobody is waiting here.</p> : <Strip rows={here.map(row)} label="People at the clinic" />}
          </section>
          {absent.length > 0 && (
            <section>
              <h2>Not here yet ({absent.length})</h2>
              <p className="small">Somebody is at the desk without a phone? Press the number.</p>
              <div className="tiles">
                {absent.map(({ number }) => <button key={number} disabled={busy} aria-label={`Number ${number}: arrived, or move`} onClick={() => setChosen(number)}>{number}</button>)}
              </div>
            </section>
          )}
        </div>

        <div className="side">
          <TheRecord line={line} />
          <details open={quietStart}>
            <summary>Clinic settings</summary>
            <div className="opened">
              <Share clinic={clinic} />
              <section>
                <h2>Numbers</h2>
                <p>{line.stopped ? 'You have stopped giving numbers.' : line.full ? 'All numbers for phones are gone.' : `The list has ${line.size} numbers today.`}</p>
                <button className="plain" disabled={busy} onClick={() => void press('stop_numbers', { stop: !line.stopped })}>
                  {line.stopped ? 'Give new numbers again' : 'Stop giving new numbers'}
                </button>
                {!line.keptOpen && (
                  <Careful ask="Numbers 3, 6, 9 and so on are kept for people who come in person. Open the rest to everybody? You can’t undo this today."
                    yes="Yes, open them" busy={busy} onYes={() => void press('open_kept_numbers')}>Open the numbers that are kept for people without a phone</Careful>
                )}
                <button className="plain" disabled={busy} onClick={() => setMoving(0)}>Bring back a number that was closed by mistake</button>
              </section>
            </div>
          </details>
        </div>
      </main>

      {chosen !== null && (
        <Box onClose={() => setChosen(null)}>
          <h2>Number {chosen}</h2>
          <div className="press">
            <button autoFocus disabled={busy} onClick={async () => { await press('desk_arrival', { number: chosen }); setChosen(null) }}>Arrived</button>
            <button className="second" disabled={busy} onClick={() => { setMoving(chosen); setChosen(null) }}>Move</button>
          </div>
          <button className="plain" onClick={() => setChosen(null)}>Cancel</button>
        </Box>
      )}
      {moving !== null && (
        <Move number={moving} busy={busy} trouble={trouble} onClose={() => { setTrouble(''); setMoving(null) }}
          onMove={async (body) => { if (await press('move_number', body)) setMoving(null) }} />
      )}
      {paper !== null && (
        <Box onClose={() => setPaper(null)}>
          <h2>Write this on a piece of paper</h2>
          <div className="ticket"><strong>{paper}</strong><span>{clinic.name}</span></div>
          <button autoFocus onClick={() => setPaper(null)}>Done</button>
        </Box>
      )}
    </div>
  )
}

function OpenLine({ clinic, onLeave, busy, trouble, onOpen }: { clinic: Clinic; onLeave: () => void; busy: boolean; trouble: string; onOpen: (body: Record<string, unknown>) => void }) {
  const { submit } = useForm(async (form) => onOpen({ size: Number(form.get('size')), minutes: Number(form.get('minutes')) }))
  return (
    <Sheet title="Good morning. Open today’s line?" above={clinic.name}>
      <form onSubmit={submit}>
        <label>How many patients can you see today?<input name="size" type="number" inputMode="numeric" min={1} max={300} defaultValue={60} required /></label>
        <label>About how many minutes for each patient?<input name="minutes" type="number" inputMode="numeric" min={1} max={120} defaultValue={8} required /></label>
        <p className="small">Every third number is kept for people who come in person.</p>
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'Opening…' : 'Open the line'}</button>
      </form>
      <LogOut onLeave={onLeave} />
    </Sheet>
  )
}

function Move({ number, busy, trouble, onMove, onClose }: {
  number: number; busy: boolean; trouble: string; onMove: (body: Record<string, unknown>) => void; onClose: () => void
}) {
  const [reason, setReason] = useState(number ? '' : 'mistake')
  const { submit } = useForm(async (form) => onMove({
    number: number || Number(form.get('number')), reason, people_ahead: reason === 'mistake' ? Number(form.get('ahead')) : 0,
  }))
  return (
    <Box onClose={onClose}>
      <h2>{number ? `Move number ${number}` : 'Bring a number back'}</h2>
      <form onSubmit={submit}>
        {!number && <label>Which number?<input name="number" type="number" inputMode="numeric" min={1} max={300} required /></label>}
        {number > 0 && (
          <fieldset>
            <legend>Why?</legend>
            <label className="choice"><input type="radio" name="reason" required onChange={() => setReason('urgent')} />Urgent care: goes to the front</label>
            <label className="choice"><input type="radio" name="reason" required onChange={() => setReason('mistake')} />Correcting a mistake</label>
          </fieldset>
        )}
        {reason === 'mistake' && <label>How many people go in first?<input name="ahead" type="number" inputMode="numeric" min={0} max={300} defaultValue={0} required /></label>}
        <p className="warn">Everybody in the line will see this, with the reason. It can’t be deleted.</p>
        <Trouble text={trouble} />
        <button disabled={busy}>{number ? `Move number ${number}` : 'Bring it back'}</button>
        <button type="button" className="plain" onClick={onClose}>Cancel</button>
      </form>
    </Box>
  )
}

function Share({ clinic }: { clinic: Clinic }) {
  const [copied, setCopied] = useState(false)
  const { line } = links(clinic)
  const text = `${clinic.name}: take your number at home and come when your turn is near. ${line}`
  return (
    <section>
      <h2>Tell your patients</h2>
      <p className="address">{line.replace(/^https?:\/\//, '')}</p>
      <p>Clinic code: <b className="together">{readable(clinic.code)}</b></p>
      <div className="actions">
        <a className="button" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        <button className="second" onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy the link'}</button>
        <a className="button second" href="/staff/poster">Print the gate poster</a>
      </div>
    </section>
  )
}

function Careful({ children, ask: question, yes, busy, onYes }: { children: ReactNode; ask: string; yes: string; busy: boolean; onYes: () => void }) {
  const [sure, setSure] = useState(false)
  if (!sure) return <button className="plain" onClick={() => setSure(true)}>{children}</button>
  return <div className="sure"><p>{question}</p><button disabled={busy} onClick={onYes}>{yes}</button><button className="plain" onClick={() => setSure(false)}>No</button></div>
}

function Box({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  return <dialog ref={box} onClose={onClose}>{children}</dialog>
}
