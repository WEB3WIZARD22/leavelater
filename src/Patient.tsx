import { useEffect, useRef, useState, type ReactNode } from 'react'

import {
  before, clock, hereBefore, howLong, leaveAt, people, problem, sentence, statusNow, type Line, type Ticket, waitFor,
} from './line'
import { areOn, canAsk, news, send, turnOn } from './messages'
import { recall, remember } from './phone'
import { reasonOf, useLine } from './useLine'

/** The page behind the clinic's link. With "#gate-…" in the address, the person has just scanned the poster. */
export function Patient({ code }: { code: string }) {
  const { line, ticket, at, missing, offline, look, press } = useLine(code)
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  const [gate, setGate] = useState(() => gateFromAddress())
  const scanned = useRef(false)

  async function act(name: string, extra?: object) {
    setBusy(true)
    setTrouble('')
    try { await press(name, extra) } catch (error) {
      setTrouble(problem(reasonOf(error)))
      if (name === 'i_am_here') setGate('')
      void look()
    } finally { setBusy(false) }
  }

  const status = line?.day && ticket ? statusNow(line, ticket) : null

  // One message for each new thing to do: leave home, you are next, it's your turn.
  const told = useRef<string | null>(null)
  useEffect(() => {
    if (!line?.day || !ticket) return
    const now = news(line, ticket, Number(recall('trip')) || 0)
    if (now && told.current !== null && told.current !== now.key) void send(now)
    told.current = now?.key ?? ''
  }, [line, ticket])

  // The page may already be open when the poster is scanned.
  useEffect(() => {
    const again = () => {
      const code = gateFromAddress()
      if (code) { scanned.current = false; setGate(code) }
    }
    addEventListener('hashchange', again)
    return () => removeEventListener('hashchange', again)
  }, [])

  // Scanning the poster is enough. Nobody has to press a second button.
  useEffect(() => {
    if (!gate || status !== 'home' || scanned.current) return
    scanned.current = true
    history.replaceState(null, '', location.pathname)
    void act('i_am_here', { gate })
  })

  if (missing) return <Message title="We can’t find this clinic">Please check the link, or ask the clinic for a new one.</Message>
  if (!line) {
    return offline
      ? <Message title="No internet"><button onClick={() => void look()}>Try again</button></Message>
      : <Message title="Opening the line…" />
  }

  return (
    <PatientView line={line} ticket={ticket} busy={busy} trouble={trouble} gate={gate}
    oldSince={offline ? at : 0} onTake={() => void act('take_number')} onGiveBack={() => void act('give_back')}>
      {(status === 'home' || status === 'here') && <Messages />}
    </PatientView>
  )
}

type View = {
  line: Line
  ticket: Ticket | null
  busy?: boolean
  trouble?: string
  gate?: string
  oldSince?: number // not 0: there is no internet, and the line is from this time
  onTake: () => void
  onGiveBack?: () => void
  onTheWay?: string // the demo knows that the visitor has left home
  children?: ReactNode // extra buttons, used by the demo
}

/** What the patient sees. The demo uses the same screen. */
export function PatientView({ line, ticket, busy = false, trouble, gate = '', oldSince = 0, onTake, onGiveBack, onTheWay, children }: View) {
  const [trip, setTrip] = useState(() => Number(recall('trip')) || 0)
  const status = line.day && ticket ? statusNow(line, ticket) : null
  const now = Date.parse(line.now)
  const leave = status === 'home' && ticket && trip ? leaveAt(line, ticket.number, trip, now) : null
  const look = status === 'home' && leave !== null && leave <= now ? 'leave' : status ?? 'new'
  return (
    <div className={`page is-${look}`}>
      <header className="band top">
        <p className="clinic">{line.clinic}</p>
        {oldSince > 0 && <p className="note" role="status">No internet. This is the line from {clock(new Date(oldSince).toISOString(), line.timezone)}.</p>}
        {!line.day && <><h1>The line is not open today</h1><p>Please come back when the clinic has opened it.</p></>}
        {line.day && !ticket && <NoNumber line={line} gate={gate} busy={busy} onTake={onTake} />}
        {line.day && ticket && status && <MyNumber line={line} ticket={ticket} status={status} leave={leave} onTheWay={onTheWay} />}
        {status === 'home' && !onTheWay && <Trip trip={trip} onChange={(minutes) => { remember('trip', String(minutes)); setTrip(minutes) }} />}
        {children}
        {trouble && <p className="trouble" role="alert">{trouble}</p>}
      </header>

      {line.day && (
        <main className="band">
          <TheLine line={line} mine={status === 'home' || status === 'here' || status === 'inside' ? ticket!.number : null} />
          <TheRecord line={line} />
          {onGiveBack && ticket && (status === 'home' || status === 'here') && <GiveBack busy={busy} onGiveBack={onGiveBack} />}
          <p className="small">LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.</p>
        </main>
      )}
    </div>
  )
}

function Messages() {
  const [on, setOn] = useState(areOn)
  const [refused, setRefused] = useState(false)
  if (on) return <p className="small">Messages are on. They work only while this page stays open, so please look at it too.</p>
  if (refused) return <p className="small">This browser doesn’t allow messages. Please keep this page open and look at it.</p>
  if (!canAsk()) return null
  return <button className="second" onClick={() => void turnOn().then((yes) => { setOn(yes); setRefused(!yes) })}>Send me a message when it’s time</button>
}

const trips = [10, 20, 30, 45, 60, 90, 120]

/** The time of the trip stays on the phone. We never ask where somebody lives. */
function Trip({ trip, onChange }: { trip: number; onChange: (minutes: number) => void }) {
  return (
    <label className="trip">
      My trip to the clinic takes
      <select value={trip || ''} onChange={(event) => onChange(Number(event.target.value))}>
        <option value="" disabled>choose</option>
        {trips.map((minutes) => <option key={minutes} value={minutes}>{howLong(minutes)}</option>)}
      </select>
    </label>
  )
}

function NoNumber({ line, gate, busy, onTake }: { line: Line; gate: string; busy: boolean; onTake: () => void }) {
  const count = line.waiting.length
  if (line.full) {
    return <><h1>{line.stopped ? 'No new numbers now' : 'All numbers are gone today'}</h1>
      <p>{line.stopped ? 'The clinic has stopped giving numbers.' : 'You don’t have to travel for nothing.'} If you are at the clinic, ask at the desk.</p></>
  }
  return (
    <>
      <h1>{gate ? 'Welcome. Take your number first.' : 'Wait at home, not at the clinic'}</h1>
      <p>{count === 0 ? 'Nobody is waiting yet.' : `${people(count)} in the line. About ${howLong(waitFor(line, count))} if you join now.`}</p>
      <button className="big" disabled={busy} onClick={onTake}>{busy ? 'Getting your number…' : 'Get my number'}</button>
      <p className="small">No account, no name and no phone number.</p>
    </>
  )
}

function MyNumber({ line, ticket, status, leave, onTheWay }: {
  line: Line; ticket: Ticket; status: Ticket['status']; leave: number | null; onTheWay?: string
}) {
  const ahead = before(line, ticket.number)
  const here = hereBefore(line, ticket.number)
  const wait = howLong(waitFor(line, ahead))
  const now = Date.parse(line.now)
  const move = line.record.find((r) => r.number === ticket.number && (r.kind === 'back' || r.kind === 'forward' || r.kind === 'missed'))
  const [title, text] = {
    home: onTheWay ? ['You are on your way', onTheWay] : leave === null
      ? [ahead === 0 ? 'You are next' : `${people(ahead)} before you`,
        `${ahead === 0 ? 'Please be at the clinic now.' : `About ${wait}.`} Say how long your trip takes, and we tell you when to leave.`]
      : leave <= now
        ? ['Leave home now', `${ahead === 0 ? 'You are next.' : `${people(ahead)} before you, about ${wait}.`} Scan the code at the gate when you arrive.`]
        : [`Leave home at about ${clock(new Date(Math.round(leave / 300_000) * 300_000).toISOString(), line.timezone)}`,
          `${people(ahead)} before you, about ${wait}. This time can change, so keep this page open or look again.`],
    here: [here === 0 ? 'You are next' : `${people(here)} before you`,
      `${here === 0 ? 'The clinic knows that you are here. Stay near the door.' : `About ${howLong(waitFor(line, here))}. The clinic knows that you are here.`}${
        ahead > here ? ` ${people(ahead - here)} with an earlier place ${ahead - here === 1 ? 'is' : 'are'} not here yet.` : ''}`],
    inside: ['It’s your turn', 'Please go in now.'],
    done: ['You were seen today', 'Your number is used. We wish you good health.'],
    closed: ['Your number is closed', 'It was called twice and you were not there. If you are at the clinic, please ask at the desk.'],
    returned: ['You gave your number back', 'Somebody else is seen sooner. Thank you.'],
  }[status]
  useEffect(() => { document.title = `${title} · LeaveLater` })
  return (
    <div className="mine" aria-live="polite">
      <div className="ticket">
        <span>Your number</span>
        <strong>{ticket.number}</strong>
        <span>{line.inside === null || status === 'inside' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(`${line.day}T12:00`)) : `Number ${line.inside} is inside now`}</span>
      </div>
      <h1>{title}</h1>
      <p>{text}</p>
      {move && (status === 'home' || status === 'here') && <p className="note">{sentence(move)}</p>}
    </div>
  )
}

function TheLine({ line, mine }: { line: Line; mine: number | null }) {
  return (
    <section>
      <h2>The line now</h2>
      {line.inside === null && line.waiting.length === 0 && <p>Nobody is waiting.</p>}
      <ol className="line">
        {line.inside !== null && <li className={line.inside === mine ? 'inside me' : 'inside'}><b>{line.inside}</b><i>inside</i></li>}
        {line.waiting.map((w) => (
          <li key={w.number} className={`${w.here ? 'here' : 'home'}${w.number === mine ? ' me' : ''}`}>
            <b>{w.number}</b><i>{w.number === mine ? 'you' : w.here ? 'here' : 'not here'}</i>
          </li>
        ))}
      </ol>
      <p className="small">“Here” means that the person is at the clinic. Next is always the first number that is here.</p>
    </section>
  )
}

export function TheRecord({ line }: { line: Line }) {
  const [all, setAll] = useState(false)
  const shown = all ? line.record : line.record.slice(0, 5)
  return (
    <section>
      <h2>Changes in the line</h2>
      <p>{people(line.seen)} seen today. {line.moved === 0 ? 'Nobody was moved.' : `Somebody was moved ${line.moved === 1 ? 'once' : `${line.moved} times`}.`}</p>
      {shown.length > 0 && (
        <ul className="record">
          {shown.map((r, i) => <li key={line.record.length - i}><time>{clock(r.at, line.timezone)}</time><span>{sentence(r)}</span></li>)}
        </ul>
      )}
      {line.record.length > 5 && !all && <button className="plain" onClick={() => setAll(true)}>Show all {line.record.length} changes</button>}
      <p className="small">Nobody can change or delete this list, not even the clinic.</p>
    </section>
  )
}

function GiveBack({ busy, onGiveBack }: { busy: boolean; onGiveBack: () => void }) {
  const [sure, setSure] = useState(false)
  if (!sure) return <section><button className="plain" onClick={() => setSure(true)}>I don’t need my number any more</button></section>
  return (
    <section className="sure">
      <p>Give your number back? You can’t get another one today.</p>
      <button disabled={busy} onClick={onGiveBack}>Yes, give it back</button>
      <button className="plain" onClick={() => setSure(false)}>No, keep it</button>
    </section>
  )
}

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page is-new"><header className="band top"><h1>{title}</h1>{children}</header></div>
}

function gateFromAddress(): string {
  return /^#gate-([0-9a-f]+)$/i.exec(location.hash)?.[1] ?? ''
}
