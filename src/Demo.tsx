import { useEffect, useState, type CSSProperties } from 'react'

import { clock, howLong, leaveAt, statusNow } from './line'
import { arrive, asLine, asTicket, newMorning, pass, takeNumber, type Morning } from './morning'
import { PatientView } from './Patient'
import { recall, remember } from './phone'

// Milliseconds for one minute of the morning. Slow until the line changes, then faster: nobody likes to wait, also not here.
const SLOW = 480, FAST = 190

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const glide = (top: number) => scrollTo({ top, behavior: calm() ? 'instant' : 'smooth' })
const changed = (morning: Morning) => morning.happened.includes('urgent')

/** A whole morning in about a minute. It plays by itself: at every stop, the button fills up and then presses itself.
 *  The visitor can press earlier, or pause. Somebody who asked their phone for less movement presses every button. */
export default function Demo() {
  const [morning, setMorning] = useState(newMorning)
  const [trip, setTrip] = useState<'home' | 'way' | 'gate'>('home')
  const [left, setLeft] = useState(0)
  const [read, setRead] = useState(false)
  const [playing, setPlaying] = useState(true)
  useState(() => remember('demo-trip', '30')) // every visitor starts with the same story

  const line = asLine(morning)
  const ticket = asTicket(morning)
  const status = ticket && statusNow(line, ticket)
  const minutes = Number(recall('demo-trip')) || 30
  const mustLeave = Boolean(ticket && trip === 'home' && leaveAt(line, ticket.number, minutes, Date.parse(line.now)) <= Date.parse(line.now))
  const atGate = trip === 'way' && morning.minute >= left + minutes
  const urgent = changed(morning) && !read
  const stopped = !ticket || urgent || (mustLeave && trip === 'home') || atGate || status === 'inside'
  const soon = !stopped && !changed(morning) && changed(pass(morning))

  useEffect(() => {
    if (stopped || soon || !playing) return
    const timer = setInterval(() => setMorning(pass), read ? FAST : SLOW)
    return () => clearInterval(timer)
  }, [stopped, soon, read, playing])

  // First the line comes into view, still as it was. Then number 17 jumps, and everybody can see it.
  useEffect(() => {
    if (!soon || !playing) return
    const strip = document.querySelector('.strip')!.getBoundingClientRect()
    const room = innerHeight - (innerHeight < 640 ? 200 : 320) // the words and one more ticket need their place below
    if (strip.bottom > room || strip.top < 50) glide(strip.top + scrollY - Math.max(50, (room - strip.height) / 2))
    const timer = setTimeout(() => setMorning(pass), 1100)
    return () => clearTimeout(timer)
  }, [soon, playing])

  // What the next press does, and how long a visitor needs to read before it.
  const stop = !ticket ? 'take' : urgent ? 'read' : status !== 'home' ? null : atGate ? 'scan' : mustLeave ? 'leave' : null
  const reading = { take: 6, read: 10, leave: 5, scan: 5 }
  const press = {
    take: () => setMorning(takeNumber),
    read: () => { setRead(true); glide(0) },
    leave: () => { setLeft(morning.minute); setTrip('way') },
    scan: () => { setMorning((m) => arrive(m, 14)); setTrip('gate') },
  }
  const go = (what: keyof typeof press) => { setPlaying(true); press[what]() }
  useEffect(() => {
    if (!stop || !playing || calm()) return
    const timer = setTimeout(press[stop], reading[stop] * 1000)
    return () => clearTimeout(timer)
  }, [stop, playing])

  const again = () => { setMorning(newMorning()); setTrip('home'); setRead(false); setPlaying(true); scrollTo(0, 0) }
  const waited = morning.arrivedAt !== null && morning.calledAt !== null ? morning.calledAt - morning.arrivedAt : null

  return (
    <div className={playing ? 'demo plays' : 'demo'} style={{ '--reading': `${stop ? reading[stop] : 0}s` } as CSSProperties}>
      <div className="demo-bar">
        <span><b>{clock(line.now, line.timezone)}</b> Demo<i>, invented people</i></span>
        <span>{status !== 'inside' && <button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>}<a href="/">End demo</a></span>
      </div>
      <PatientView tripName="demo-trip" line={line} ticket={ticket} onTake={() => go('take')}
        onTheWay={trip === 'way' ? {
          arrived: atGate, title: atGate ? 'You have arrived' : 'You are on your way',
          text: atGate ? 'Scan the code, and the clinic knows that you are here.' : `${howLong(left + minutes - morning.minute)} to go. The line moves on without you standing in it.`,
        } : undefined}>
        {!urgent && status === 'home' && mustLeave && trip === 'home' && (
          <button className="big" onClick={() => go('leave')}>Leave home</button>
        )}
        {atGate && status === 'home' && (
          <button className="big" onClick={() => go('scan')}>Scan the code at the gate</button>
        )}
        {status === 'inside' && waited !== null && (
          <div className="result">
            <p className="big-words">{howLong(waited)}<span>not {howLong(morning.calledAt!)}</span></p>
            <p className="small">Waiting time at the clinic, in this demo.</p>
            <dl>
              <dt>You</dt><dd style={{ width: `${(waited / morning.calledAt!) * 100}%` }} />
              <dt>Somebody who came at 8:00 to keep this place</dt><dd />
            </dl>
            <div className="actions"><a className="button" href="/staff">Open a line for my clinic</a><button className="second" onClick={again}>Play it again</button></div>
          </div>
        )}
      </PatientView>
      {urgent && (
        <div className="tell" role="status">
          <p><b>Number 17 goes first: urgent care.</b> In a paper line, somebody just walks past you. Here, everybody sees the reason.</p>
          <button onClick={() => go('read')}>Go on</button>
        </div>
      )}
    </div>
  )
}
