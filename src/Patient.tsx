import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { renderSVG } from 'uqr'

import {
  about, before, beThereAt, clock, dayName, goesOn, hereBefore, howLong, leaveAt, people, problem, sentence, statusNow, turnAt, type Line,
  type NextDay, type Ticket, waitFor,
} from './line'
import { ticketLink } from './code'
import { Logo } from './Logo'
import { forgetNote, Note, NoteNow } from './Note'
import { areOn, canAsk, news, send, turnOn } from './messages'
import { recall, remember } from './phone'
import { Box } from './Sheet'
import { Strip, rowsOf } from './Strip'
import { reasonOf, useLine } from './useLine'

const Scan = lazy(() => import('./Scan'))

/** The page behind the clinic's link. With "#gate-…" in the address, the person has just scanned the poster. */
export function Patient({ code }: { code: string }) {
  const { line, ticket, later, giveBackLater, at, missing, offline, look, press } = useLine(code)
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

  // Without a number there is no visit, so the note for the doctor goes too. A phone can have more than one owner.
  const over = Boolean(line) && !later && (!status || status === 'returned')
  useEffect(() => { if (over) forgetNote(code) }, [over, code])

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

  if (later) {
    return <Later code={code} later={later} busy={busy} trouble={trouble} onGiveBack={async () => {
      setBusy(true)
      setTrouble('')
      try { await giveBackLater() } catch (error) { setTrouble(problem(reasonOf(error))) } finally { setBusy(false) }
    }} />
  }

  return (
    <PatientView line={line} ticket={ticket} busy={busy} trouble={trouble} gate={gate} messages={<Messages />}
      note={status === 'inside' ? <NoteNow code={code} /> : <Note code={code} />}
      arrive={<Arrive code={code} onGate={(found) => { scanned.current = false; setGate(found) }} />}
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
  arrive?: ReactNode // the button to scan the poster at the gate
  note?: ReactNode // the note for the doctor
  children?: ReactNode // extra buttons, used by the demo
}

/** What the patient sees. First what to do, then the number, then the line. The demo uses the same screen. */
export function PatientView({ line, ticket, busy = false, trouble, gate = '', oldSince = 0, onTake, onGiveBack, onTheWay, messages, arrive, note, children, tripName = 'trip' }: View) {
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
    <TheLine line={line} mine={waiting ? ticket!.number : null} />
    {(ticket || line.moved > 0 || line.movedTo) && <TheRecord line={line} />}
  </>
  return (
    <div className={`page is-${look} ${alone ? 'alone' : 'split'}${waiting ? ' joined' : ''}`}>
      <header className="band top">
        <Logo />
        <div className="face">
          <p className="clinic">{line.clinic}</p>
          {oldSince > 0 && <p className="note" role="status">No internet. This is the line from {clock(new Date(oldSince).toISOString(), line.timezone)}.</p>}
          {!line.day && <><h1>The line is not open today</h1><p>{line.clinic} opens a new line each morning. Please look again later.</p><a className="button second" href="/number">Choose another clinic</a></>}
          {line.day && !ticket && <NoNumber line={line} gate={gate} busy={busy} onTake={onTake} />}
          {line.day && ticket && status && <MyNumber line={line} ticket={ticket} status={status} trip={trip} leave={leave} onTheWay={onTheWay}>
            {/* What to do comes right after the sentence, so it is never below the screen. */}
            {trouble && <p className="trouble" role="alert">{trouble}</p>}
            {children}
            {question}
            {status === 'home' && arrive}
            {status === 'inside' && note}
            {(status === 'here' || (look === 'home' && trip > 0)) && messages}
          </MyNumber>}
          {!ticket && trouble && <p className="trouble" role="alert">{trouble}</p>}
        </div>
      </header>

      {line.day && (
        <main className="band">
          {alone ? <details><summary>See the line and its changes</summary><div className="opened">{theLine}</div></details> : theLine}
          {waiting && note}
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
      {trip ? 'My trip takes' : 'How long is your trip? We tell you when to leave.'}
      <select value={trip || ''} onChange={(event) => onChange(Number(event.target.value))}>
        <option value="" disabled>Choose</option>
        {trips.map((minutes) => <option key={minutes} value={minutes}>{howLong(minutes)}</option>)}
      </select>
    </label>
  )
}

function NoNumber({ line, gate, busy, onTake }: { line: Line; gate: string; busy: boolean; onTake: () => void }) {
  const count = line.waiting.length
  const on = goesOn(line)
  if (line.planned) {
    return <><h1>The line is not open yet</h1>
      <p>{people(count)} from an earlier day go first today{on ? `, from about ${clock(on, line.timezone)}` : ''}. New numbers come when the clinic opens the line.</p></>
  }
  if (line.full) {
    return <><h1>{line.stopped ? 'No new numbers now' : 'All numbers are gone today'}</h1>
      <p>{line.movedTo ? 'The clinic can’t see more people today.' : line.stopped ? 'The clinic has stopped giving numbers.' : 'You don’t have to travel for nothing.'} If you are at the clinic, ask at the desk.</p></>
  }
  return (
    <>
      <h1>{gate ? 'Welcome. Take your number first.' : <>Wait at home, <span className="together">not at the clinic</span></>}</h1>
      <p>{count === 0 ? 'Nobody is waiting yet.' : `${people(count)} in the line. If you join now, your turn is at about ${about(Date.parse(line.now) + waitFor(line, count) * 60_000, line.timezone)}.`}</p>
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
  const now = Date.parse(line.now)
  const on = goesOn(line)
  const turn = `Your turn is at about ${about(turnAt(line, ticket.number, now), line.timezone)}`
  const be = beThereAt(line, ticket.number, trip, now)
  const waiting = status === 'home' || status === 'here'
  const move = line.record.find((r) => r.number === ticket.number && (r.kind === 'back' || r.kind === 'forward' || r.kind === 'missed'))
  const [title, text] = {
    home: onTheWay ? [onTheWay.title, onTheWay.text] : leave === null
      ? be <= now
        ? ['Come to the clinic now', ahead === 0 ? 'You are next.' : `${turn}. ${people(ahead)} before you.`]
        : [<>Be at the clinic <span className="together">by {about(be, line.timezone)}</span></>, `${turn}. ${ahead === 0 ? 'You are the first.' : `${people(ahead)} before you.`}`]
      : leave <= now
        ? ['Leave home now', `${ahead === 0 ? 'You are next' : `${turn}, with ${people(ahead)} before you`}.`]
        : [<>Leave home at <span className="together">about {about(leave, line.timezone)}</span></>,
          `Be at the clinic by ${about(be, line.timezone)}. ${turn}. This can change, so check again later.`],
    here: [here === 0 ? 'You are next' : `${people(here)} here before you`,
      `${here === 0 ? 'The clinic knows that you are here. Stay near the door.' : `Your turn is at about ${about(now + waitFor(line, here) * 60_000, line.timezone)}. The clinic knows that you are here.`}${
        ahead > here ? ` ${people(ahead - here)} with an earlier place ${ahead - here === 1 ? 'is' : 'are'} not here yet.` : ''}`],
    inside: ['It’s your turn', 'Please go in now.'],
    done: ['You were seen today', 'Your number is used. We wish you good health.'],
    closed: ['Your number is closed', 'It was called twice and you were not there. If you are at the clinic, please ask at the desk.'],
    moved: [`The line moved to ${line.movedTo ? dayName(line.movedTo) : 'another day'}`, 'You have no number for that day. To come then, take a new number on that morning.'],
    returned: ['You gave your number back', 'Somebody else is seen sooner. Thank you.'],
  }[status]
  const words = useRef<HTMLHeadingElement>(null)
  useEffect(() => { document.title = `${words.current?.textContent} · LeaveLater` })
  return (
    <div className="mine">
      <div className="words" aria-live="polite"><h1 ref={words}>{title}</h1><p>{text}</p></div>
      {waiting && on && <p className="note">{line.pausedUntil ? 'The clinic has a break. The line goes on' : 'The line starts'} at {clock(on, line.timezone)}.</p>}
      {move && waiting && <p className="note">{sentence(move)}</p>}
      {children}
      <div className="ticket">
        <span>Your number</span>
        <strong>{ticket.number}</strong>
        {ticket.check && (waiting || status === 'inside') && <Proof check={ticket.check} link={ticketLink(location.origin, line.code, ticket.number, ticket.check)} />}
        <span>{line.inside === null || status === 'inside' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(`${line.day}T12:00`)) : `Number ${line.inside} is inside now`}</span>
      </div>
    </div>
  )
}

/** Anybody can say "number 14 is mine". Only the real owner knows this code. */
function Proof({ check, link }: { check: number; link: string }) {
  const [big, setBig] = useState(false)
  return (
    <div className={big ? 'proof with-qr big-qr' : 'proof with-qr'}>
      <button type="button" aria-pressed={big} aria-label="Your code for the clinic. Press to make it bigger or smaller." onClick={() => setBig(!big)} dangerouslySetInnerHTML={{ __html: renderSVG(link, { border: 2 }) }} />
      <p>Secret code <b>{check}</b><small>The clinic scans this, or you say it. It proves that the number is yours.</small></p>
    </div>
  )
}

/** For somebody who stands at the gate with this page open. */
function Arrive({ code, onGate }: { code: string; onGate: (gate: string) => void }) {
  const [open, setOpen] = useState(false)
  const [wrong, setWrong] = useState(false)
  function read(text: string) {
    const [, clinic, gate] = /\/c\/([0-9a-z]+)#gate-([0-9a-f]+)/i.exec(text) ?? []
    if (clinic?.toLowerCase() !== code) return setWrong(true)
    setOpen(false)
    onGate(gate)
  }
  return <>
    <button className="second" onClick={() => { setWrong(false); setOpen(true) }}>I’m at the clinic</button>
    {open && (
      <Box onClose={() => setOpen(false)}>
        <h2>Scan the poster at the gate</h2>
        {wrong ? <><p className="warn" role="alert">This is not the gate poster of this clinic.</p><button onClick={() => setWrong(false)}>Scan again</button></>
          : <Suspense fallback={<p>Opening the camera…</p>}><Scan onRead={read} /></Suspense>}
        <p>No poster? Show your code at the desk. They can scan it.</p>
        <button className="plain" onClick={() => setOpen(false)}>Cancel</button>
      </Box>
    )}
  </>
}

/** The clinic could not see this person, and gave another day. */
function Later({ code, later, busy, trouble, onGiveBack }: { code: string; later: NextDay; busy: boolean; trouble: string; onGiveBack: () => void }) {
  const turn = Date.parse(later.startsAt) + (later.number - 1) * later.minutes * 60_000
  useEffect(() => { document.title = `New day: ${dayName(later.day)} · LeaveLater` })
  return (
    <div className="page is-moved alone">
      <header className="band top">
        <Logo />
        <div className="face">
          <p className="clinic">{later.clinic}</p>
          <div className="mine">
            <div className="words" aria-live="polite">
              <h1>New day: {dayName(later.day)}</h1>
              <p>The clinic could not see everybody. You keep your place in the line. Your turn is at about {about(turn, later.timezone)}.</p>
            </div>
            {trouble && <p className="trouble" role="alert">{trouble}</p>}
            <div className="ticket">
              <span>Your new number</span>
              <strong>{later.number}</strong>
              <Proof check={later.check} link={ticketLink(location.origin, code, later.number, later.check, later.day)} />
              <span>It was number {later.was}</span>
            </div>
            <p>Open this page again on that morning. It tells you when to leave home.</p>
          </div>
        </div>
      </header>
      <main className="band"><Note code={code} /><footer className="quiet">
        <GiveBack busy={busy} onGiveBack={onGiveBack} later />
        <p>LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.</p>
      </footer></main>
    </div>
  )
}

function TheLine({ line, mine }: { line: Line; mine: number | null }) {
  const [all, setAll] = useState(false)
  const rows = rowsOf(line, mine, all)
  const hidden = rowsOf(line, mine, true).length > rowsOf(line, mine, false).length
  if (rows.length === 0) return null
  return (
    <section className="the-line">
      <h2>The line now</h2>
      <Strip rows={rows} label="The line now. The first person is at the top." />
      {all && <p className="small">The first number that is at the clinic goes in next. “Not here yet” can mean at home or on the way.</p>}
      {hidden && <button className="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'See the whole line'}</button>}
    </section>
  )
}

const moves = ['forward', 'back', 'reopened', 'moved_day', 'carried', 'paused']

/** Only the moves are shown at once. A number that was given at the desk changes nobody's place. */
export function TheRecord({ line }: { line: Line }) {
  const [all, setAll] = useState(false)
  const moved = line.record.filter((r) => moves.includes(r.kind)).slice(0, 2)
  const shown = all ? line.record : moved
  return (
    <section className="changes">
      {moved.length > 0 || all ? <h2>Changes in the line</h2> : <h2 className="calm">Nobody was moved today</h2>}
      {shown.length > 0 && (
        <ul className="record">
          {shown.map((r, i) => <li key={`${r.at} ${r.kind} ${r.number} ${i}`}><time>{clock(r.at, line.timezone)}</time><span>{sentence(r, line.timezone)}</span></li>)}
        </ul>
      )}
      {shown.length > 0 && <p className="small">Nobody can delete this record, not even the clinic.</p>}
      {line.record.length > moved.length && <button className="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `See the full record (${line.record.length})`}</button>}
    </section>
  )
}

function GiveBack({ busy, onGiveBack, later = false }: { busy: boolean; onGiveBack: () => void; later?: boolean }) {
  const [sure, setSure] = useState(false)
  if (!sure) return <button className="plain" onClick={() => setSure(true)}>{later ? 'I can’t come on that day' : 'I don’t need my number any more'}</button>
  return (
    <section className="sure">
      <p>Give your number back? {later ? 'You lose your place in that line.' : 'You can’t get another one today.'}</p>
      <button disabled={busy} onClick={onGiveBack}>Yes, give it back</button>
      <button className="plain" onClick={() => setSure(false)}>No, keep it</button>
    </section>
  )
}

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page is-new alone"><header className="band top"><Logo href="/" /><div className="face"><h1>{title}</h1>{children}</div></header></div>
}

function gateFromAddress(): string {
  return /^#gate-([0-9a-f]+)$/i.exec(location.hash)?.[1] ?? ''
}
