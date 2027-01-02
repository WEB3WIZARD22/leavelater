import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { call } from './call'
import { clock, dayName, goesOn, moveOf, people, problem, type Line } from './line'
import { Message, TheRecord } from './Patient'
import { Poster } from './Poster'
import { ask, enter, forgot, leave, links, newPassword, signedIn, type Clinic } from './clinic'
import { Logo } from './Logo'
import { judge, readable, type Verdict } from './code'
import { Box, Sheet, Trouble, useForm } from './Sheet'
import { Strip, type Row } from './Strip'
import { backend, reasonOf } from './useLine'

const Scan = lazy(() => import('./Scan'))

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
        <p className="small">Patients find this name in the list of clinics.</p>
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
  const [paper, setPaper] = useState<{ number: number; check: number } | null>(null)
  const [late, setLate] = useState(false)
  const [told, setTold] = useState('')
  const [scanning, setScanning] = useState<'camera' | 'checking' | Verdict | null>(null)
  const [checks, setChecks] = useState<Record<string, number>>({})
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

  // The secret codes, asked for only when somebody new is in the line.
  const unknown = line?.day && !line.planned ? [line.inside, ...line.waiting.map((w) => w.number)].filter((n) => n !== null && !checks[n]).join() : ''
  useEffect(() => {
    if (unknown) void ask<Record<string, number>>('desk_checks').then(setChecks, () => {})
  }, [unknown])

  async function press(name: string, body: Record<string, unknown> = {}) {
    if (pressing.current) return null
    pressing.current = true
    setBusy(true)
    setTrouble('')
    try {
      const answer = await ask<Line | { number: number; check: number; line: Line }>(name, body)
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

  async function verify(text: string) {
    setScanning('checking')
    try {
      // The newest line and codes: this person may have taken the number a moment ago.
      const [now, codes] = await Promise.all([call<Line>(backend, 'get_line', { clinic_code: clinic.code }), ask<Record<string, number>>('desk_checks')])
      const verdict = judge(text, clinic.code, now, codes)
      setChecks(codes)
      setLine(verdict.arrived ? await ask<Line>('desk_arrival', { number: verdict.arrived }) : now)
      setScanning(verdict)
    } catch (error) { setScanning({ good: false, title: 'We could not check it', text: problem(reasonOf(error)) }) }
  }

  // A patient's code that was scanned with the camera of the phone opens this page with the ticket in the address.
  const open = Boolean(line?.day && !line.planned)
  useEffect(() => {
    if (!open || !location.hash.startsWith('#n-')) return
    const ticket = location.hash
    history.replaceState(null, '', location.pathname)
    void verify(ticket)
  }, [open])

  if (!line) return offline ? <Message title="No internet"><button onClick={() => void look()}>Try again</button></Message> : <Message title="Opening the line…" />
  if (!line.day || line.planned) return <OpenLine first={line.planned ? line.waiting.length : 0} clinic={clinic} onLeave={onLeave} busy={busy} trouble={trouble} onOpen={(body) => void press('open_line', body)} />

  // In an empty line, the link and the poster matter most. So the settings start open then.
  const quietStart = line.inside === null && line.waiting.length === 0 && line.seen === 0
  const on = goesOn(line)
  const more = ({ number, was }: Line['waiting'][number]) => <>{checks[number] && <>Code <b className="check">{checks[number]}</b></>}{was && <small>Was number {was}</small>}</>
  const row = (who: Line['waiting'][number], i: number): Row => ({
    number: who.number, look: i === 0 ? 'me' : 'here', text: more(who), note: moveOf(line, who.number),
    extra: <button className="plain" disabled={busy} aria-label={`Move number ${who.number}`} onClick={() => setMoving(who.number)}>Move</button>,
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
          {line.inside !== null && checks[line.inside] && <p className="ask-code">Ask for the secret code. It must be <b>{checks[line.inside]}</b></p>}
          {on && line.pausedUntil && <div className="note break"><p>Break until {clock(on, line.timezone)}</p><button className="plain" disabled={busy} onClick={() => void press('pause_line')}>Go on now</button></div>}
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
            <button onClick={() => setScanning('camera')}>Scan a patient’s code</button>
            <p className="small">It shows if the number is really theirs.</p>
            <button className="second" disabled={busy || line.stopped} data-off={line.stopped ? '' : undefined} onClick={async () => {
              const answer = await press('desk_number')
              if (answer && 'number' in answer) setPaper(answer)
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
          {(line.waiting.length > 0 || line.movedTo) && (
            <section>
              <h2>{line.movedTo && line.waiting.length === 0 ? `Moved to ${dayName(line.movedTo)}` : 'Can’t see everybody in time?'}</h2>
              <p>{line.movedTo && line.waiting.length === 0 ? `${people(line.shifted?.length ?? 0)} will come first on that day.` : 'Tell the whole line at once: a break, or another day.'}</p>
              <div className="actions">
                <button className="second" disabled={busy} onClick={() => setLate(true)}>{line.movedTo && line.waiting.length === 0 ? 'Change the day' : 'Change the time or day'}</button>
                {line.movedTo && <button className="plain" onClick={() => setTold(line.movedTo!)}>Tell people on WhatsApp</button>}
              </div>
            </section>
          )}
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
          <p>{more(absent.find((w) => w.number === chosen) ?? { number: chosen, here: false })}</p>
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
      {scanning && (
        <Box onClose={() => setScanning(null)}>
          {scanning === 'camera' ? <>
            <h2>Scan the code on the patient’s phone</h2>
            <Suspense fallback={<p>Opening the camera…</p>}><Scan onRead={(text) => void verify(text)} /></Suspense>
            <p className="small">No camera? Ask for the secret code. It must be the same as in your list.</p>
            <button className="plain" onClick={() => setScanning(null)}>Cancel</button>
          </> : scanning === 'checking' ? <h2>One moment…</h2> : <>
            <div className={scanning.good ? 'verdict good' : 'verdict bad'} role="alert"><b aria-hidden="true">{scanning.good ? '✓' : '✕'}</b><h2>{scanning.title}</h2><p>{scanning.text}</p></div>
            <button autoFocus onClick={() => setScanning(null)}>Done</button>
            <button className="plain" onClick={() => setScanning('camera')}>Scan the next person</button>
          </>}
        </Box>
      )}
      {late && (
        <Late line={line} busy={busy} trouble={trouble} onClose={() => { setTrouble(''); setLate(false) }}
          onPause={async (until) => { if (await press('pause_line', { until })) setLate(false) }}
          onDay={async (to_day, starts) => { if (await press('move_day', { to_day, starts })) { setLate(false); setTold(to_day) } }} />
      )}
      {told && (
        <Box onClose={() => setTold('')}>
          <h2>Everybody moved to {dayName(told)}</h2>
          <p>Each phone shows the new day as soon as its page is open. Tell people on WhatsApp too, so that nobody travels for nothing.</p>
          <a className="button" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${clinic.name}: we can’t see everybody today. If you have a number and were not seen, your visit is on ${dayName(told)}. You keep your place. See your new number: ${links(clinic).line}`)}`}>Tell people on WhatsApp</a>
          <p className="small">People with a paper keep it. On that day you see their old number next to the new one.</p>
          <button className="plain" onClick={() => setTold('')}>Done</button>
        </Box>
      )}
      {paper !== null && (
        <Box onClose={() => setPaper(null)}>
          <h2>Write this on a piece of paper</h2>
          <div className="ticket"><strong>{paper.number}</strong><span className="proof">Secret code <b>{paper.check}</b></span><span>{clinic.name}</span></div>
          <button autoFocus onClick={() => setPaper(null)}>Done</button>
        </Box>
      )}
    </div>
  )
}

function OpenLine({ first, clinic, onLeave, busy, trouble, onOpen }: { first: number; clinic: Clinic; onLeave: () => void; busy: boolean; trouble: string; onOpen: (body: Record<string, unknown>) => void }) {
  const { submit } = useForm(async (form) => onOpen({ size: Number(form.get('size')), minutes: Number(form.get('minutes')) }))
  return (
    <Sheet title="Good morning. Open today’s line?" above={clinic.name}>
      <form onSubmit={submit}>
        {first > 0 && <p className="warn">{people(first)} from an earlier day {first === 1 ? 'goes' : 'go'} first. Please count them too.</p>}
        <label>How many patients can you see today?<input name="size" type="number" inputMode="numeric" min={Math.max(1, first)} max={300} defaultValue={Math.max(60, first)} required /></label>
        <label>About how many minutes for each patient?<input name="minutes" type="number" inputMode="numeric" min={1} max={120} defaultValue={8} required /></label>
        <p className="small">Every third number is kept for people who come in person.</p>
        <p className="small">You open a new line each morning. Your clinic’s name, link and poster stay the same.</p>
        <Trouble text={trouble} />
        <button disabled={busy}>{busy ? 'Opening…' : 'Open the line'}</button>
      </form>
      <LogOut onLeave={onLeave} />
    </Sheet>
  )
}

/** The clinic is late, or can't see everybody. One press tells the whole line. */
function Late({ line, busy, trouble, onPause, onDay, onClose }: {
  line: Line; busy: boolean; trouble: string; onPause: (until: string) => void; onDay: (day: string, starts: string) => void; onClose: () => void
}) {
  const waiting = line.waiting.length
  const [what, setWhat] = useState(waiting ? '' : 'day')
  const after = (days: number) => new Date(Date.parse(`${line.day}T12:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  const { submit } = useForm(async (form) => what === 'day'
    ? onDay(String(form.get('day')), String(form.get('starts'))) : onPause(String(form.get('until'))))
  return (
    <Box onClose={onClose}>
      <h2>{waiting ? 'When can you go on?' : 'Change the day'}</h2>
      <form onSubmit={submit}>
        {waiting > 0 && (
          <fieldset>
            <legend>{people(waiting)} {waiting === 1 ? 'is' : 'are'} waiting</legend>
            <label className="choice"><input type="radio" name="what" required onChange={() => setWhat('pause')} />Later today</label>
            <label className="choice"><input type="radio" name="what" required onChange={() => setWhat('day')} />On another day</label>
          </fieldset>
        )}
        {what === 'pause' && <label>The line goes on at<input name="until" type="time" required /></label>}
        {what === 'day' && <>
          <label>New day<input name="day" type="date" min={after(1)} max={after(60)} defaultValue={line.movedTo ?? after(1)} required /></label>
          <label>The line starts at<input name="starts" type="time" defaultValue="08:00" required /></label>
        </>}
        {what && <p className="warn">{what === 'day' ? 'Everybody who waits keeps the same order and goes first on that day. No new numbers today.' : 'Every phone counts again from this time.'}</p>}
        <Trouble text={trouble} />
        <button disabled={busy || !what}>{what === 'day' ? 'Move everybody' : 'Save'}</button>
        <button type="button" className="plain" onClick={onClose}>Cancel</button>
      </form>
    </Box>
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
  const [listed, setListed] = useState(clinic.listed)
  const { busy, trouble, submit } = useForm(async () => { setListed((await ask<Clinic>('show_in_list', { show: !listed })).listed) })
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
      <form onSubmit={submit}>
        <p>{listed ? 'Patients can find your clinic in the list on our website.' : 'Your clinic is hidden. Patients need your link or code.'}</p>
        <Trouble text={trouble} />
        <button className="plain" disabled={busy}>{listed ? 'Hide my clinic from the list' : 'Show my clinic in the list'}</button>
      </form>
    </section>
  )
}

function Careful({ children, ask: question, yes, busy, onYes }: { children: ReactNode; ask: string; yes: string; busy: boolean; onYes: () => void }) {
  const [sure, setSure] = useState(false)
  if (!sure) return <button className="plain" onClick={() => setSure(true)}>{children}</button>
  return <div className="sure"><p>{question}</p><button disabled={busy} onClick={onYes}>{yes}</button><button className="plain" onClick={() => setSure(false)}>No</button></div>
}
