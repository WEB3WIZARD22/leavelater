import { useEffect, useRef, useState, type ReactNode } from 'react'

import {
  before, clock, hereBefore, howLong, leaveAt, people, problem, sentence, statusNow, type Line, type Ticket, waitFor,
} from './line'
import { areOn, canAsk, news, send, turnOn } from './messages'
import { recall, remember } from './phone'
import { Strip, rowsOf } from './Strip'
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
    <PatientView line={line} ticket={ticket} busy={busy} trouble={trouble} gate={gate} messages={<Messages />}
      oldSince={offline ? at : 0} onTake={() => void act('take_number')} onGiveBack={() => void act('give_back')} />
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
  onTheWay?: { title: string; text: string; arrived: boolean } // the demo knows that the visitor has left home
  tripName?: string // the demo must not change the trip to a real clinic
  messages?: ReactNode // the button for messages
  children?: ReactNode // extra buttons, used by the demo
  beside?: ReactNode // a word about the line, used by the demo
}

/** What the patient sees. First what to do, then the number, then the line. The demo uses the same screen. */
export function PatientView({ line, ticket, busy = false, trouble, gate = '', oldSince = 0, onTake, onGiveBack, onTheWay, messages, children, beside, tripName = 'trip' }: View) {
  const [trip, setTrip] = useState(() => Number(recall(tripName)) || 0)
  const status = line.day && ticket ? statusNow(line, ticket) : null
  const now = Date.parse(line.now)
  const leave = status === 'home' && ticket && trip ? leaveAt(line, ticket.number, trip, now) : null
  const look = onTheWay?.arrived && status === 'home' ? 'here' : status === 'home' && leave !== null && leave <= now ? 'leave' : status ?? 'new'
  const waiting = status === 'home' || status === 'here'
  const question = status === 'home' && !onTheWay && <Trip trip={trip} onChange={(minutes) => { remember(tripName, String(minutes)); setTrip(minutes) }} />
  // When there is nothing left to wait for, the page shows one thing only.
  const alone = !line.day || (status !== null && !waiting)
  const theLine = <>
    <TheLine line={line} mine={waiting ? ticket!.number : null} beside={beside} />
    {(ticket || line.moved > 0) && <TheRecord line={line} />}
  </>
  return (
    <div className={`page is-${look} ${alone ? 'alone' : 'split'}`}>
      <header className="band top">
        <div className="face">
          <p className="clinic">{line.clinic}</p>
          {oldSince > 0 && <p className="note" role="status">No internet. This is the line from {clock(new Date(oldSince).toISOString(), line.timezone)}.</p>}
          {!line.day && <><h1>The line is not open today</h1><p>Please come back when the clinic has opened it.</p></>}
          {line.day && !ticket && <NoNumber line={line} gate={gate} busy={busy} onTake={onTake} />}
          {line.day && ticket && status && <MyNumber line={line} ticket={ticket} status={status} trip={trip} leave={leave} onTheWay={onTheWay}>
            {/* What to do comes right after the sentence, so it is never below the screen. */}
            {!trip && question}
            {status === 'home' && children}
          </MyNumber>}
          {trip > 0 && question}
          {(status === 'here' || (look === 'home' && trip > 0)) && messages}
          {status !== 'home' && children}
          {trouble && <p className="trouble" role="alert">{trouble}</p>}
        </div>
      </header>

      {line.day && (
        <main className="band">
          {alone ? <details><summary>See the line and its changes</summary><div className="opened">{theLine}</div></details> : theLine}
          <footer className="quiet">
            {onGiveBack && waiting && <GiveBack busy={busy} onGiveBack={onGiveBack} />}
            <p>LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.</p>
          </footer>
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
    <label className={trip ? 'trip' : 'trip first'}>
      {trip ? 'My trip takes' : 'How long is your trip to the clinic?'}
      <select value={trip || ''} onChange={(event) => onChange(Number(event.target.value))}>
        <option value="" disabled>Choose</option>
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

function MyNumber({ line, ticket, status, trip, leave, onTheWay, children }: {
  line: Line; ticket: Ticket; status: Ticket['status']; trip: number; leave: number | null; onTheWay?: View['onTheWay']; children?: ReactNode
}) {
  const ahead = before(line, ticket.number)
  const here = hereBefore(line, ticket.number)
  const wait = howLong(waitFor(line, ahead))
  const now = Date.parse(line.now)
  const move = line.record.find((r) => r.number === ticket.number && (r.kind === 'back' || r.kind === 'forward' || r.kind === 'missed'))
  const [title, text] = {
    home: onTheWay ? [onTheWay.title, onTheWay.text] : leave === null
      ? [ahead === 0 ? 'You are next' : `${people(ahead)} before you`,
        `${ahead === 0 ? 'Please be at the clinic now.' : `About ${wait}.`} Tell us how long your trip takes, and we tell you when to leave.`]
      : leave <= now
        ? ['Leave home now', `${ahead === 0 ? 'You are next' : `${people(ahead)} before you, about ${wait}`}, and your trip takes ${howLong(trip)}. Scan the code at the gate when you arrive.`]
        : [`Leave home at about ${clock(new Date(Math.round(leave / 300_000) * 300_000).toISOString(), line.timezone)}`,
          `${people(ahead)} before you, about ${wait}. This time can change, so check again later.`],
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
      <h1>{title}</h1>
      <p>{text}</p>
      {move && (status === 'home' || status === 'here') && <p className="note">{sentence(move)}</p>}
      {children}
      <div className="ticket">
        <span>Your number</span>
        <strong>{ticket.number}</strong>
        <span>{line.inside === null || status === 'inside' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(`${line.day}T12:00`)) : `Number ${line.inside} is inside now`}</span>
      </div>
    </div>
  )
}

function TheLine({ line, mine, beside }: { line: Line; mine: number | null; beside?: ReactNode }) {
  const [all, setAll] = useState(false)
  const rows = rowsOf(line, mine, all)
  const hidden = rowsOf(line, mine, true).length > rowsOf(line, mine, false).length
  return (
    <section className="the-line">
      {beside}
      <h2>The line now</h2>
      {rows.length === 0 ? <p>Nobody is waiting.</p> : <Strip rows={rows} label="The line now. The first person is at the top." />}
      {all && <p className="small">The first number that is at the clinic goes in next. “Not here yet” can mean at home or on the way.</p>}
      {hidden && <button className="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'See the whole line'}</button>}
    </section>
  )
}

const moves = ['forward', 'back', 'reopened']

/** Only the moves are shown at once. A number that was given at the desk changes nobody's place. */
export function TheRecord({ line }: { line: Line }) {
  const [all, setAll] = useState(false)
  const moved = line.record.filter((r) => moves.includes(r.kind)).slice(0, 2)
  const shown = all ? line.record : moved
  return (
    <section>
      {line.moved > 0 || all ? <h2>Changes in the line</h2> : <h2 className="calm">Nobody was moved today</h2>}
      {line.moved > 0 && <p>Somebody was moved {line.moved === 1 ? 'once' : `${line.moved} times`} today. Nobody can delete this record, not even the clinic.</p>}
      {shown.length > 0 && (
        <ul className="record">
          {shown.map((r, i) => <li key={`${r.at} ${r.kind} ${r.number} ${i}`}><time>{clock(r.at, line.timezone)}</time><span>{sentence(r)}</span></li>)}
        </ul>
      )}
      {line.record.length > moved.length && <button className="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `See the full record (${line.record.length})`}</button>}
    </section>
  )
}

function GiveBack({ busy, onGiveBack }: { busy: boolean; onGiveBack: () => void }) {
  const [sure, setSure] = useState(false)
  if (!sure) return <button className="plain" onClick={() => setSure(true)}>I don’t need my number any more</button>
  return (
    <section className="sure">
      <p>Give your number back? You can’t get another one today.</p>
      <button disabled={busy} onClick={onGiveBack}>Yes, give it back</button>
      <button className="plain" onClick={() => setSure(false)}>No, keep it</button>
    </section>
  )
}

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page is-new alone"><header className="band top"><div className="face"><h1>{title}</h1>{children}</div></header></div>
}

function gateFromAddress(): string {
  return /^#gate-([0-9a-f]+)$/i.exec(location.hash)?.[1] ?? ''
}
