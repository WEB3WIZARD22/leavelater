import { useEffect, useState } from 'react'

import { clock, howLong, leaveAt, statusNow } from './line'
import { arrive, asLine, asTicket, newMorning, pass, takeNumber } from './morning'
import { PatientView } from './Patient'
import { recall, remember } from './phone'

// Milliseconds for one minute of the morning. Slow until the line changes, then faster: nobody likes to wait, also not here.
const SLOW = 480, FAST = 190

/** On a small phone the message could be below the screen, and the clock has stopped for it. */
const intoView = (box: HTMLElement | null) => box?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
const toTheLine = (box: HTMLElement | null) => box?.scrollIntoView({ block: 'start', behavior: 'smooth' })
const toTheTop = () => scrollTo({ top: 0, behavior: 'smooth' })

/** A whole morning in about a minute. The clock stops whenever the visitor has something to read or to press. */
export default function Demo() {
  const [morning, setMorning] = useState(newMorning)
  const [trip, setTrip] = useState<'home' | 'way' | 'gate'>('home')
  const [left, setLeft] = useState(0)
  const [read, setRead] = useState(false)
  useState(() => remember('demo-trip', '30')) // every visitor starts with the same story

  const line = asLine(morning)
  const ticket = asTicket(morning)
  const status = ticket && statusNow(line, ticket)
  const minutes = Number(recall('demo-trip')) || 30
  const mustLeave = Boolean(ticket && trip === 'home' && leaveAt(line, ticket.number, minutes, Date.parse(line.now)) <= Date.parse(line.now))
  const urgent = morning.happened.includes('urgent') && !read
  const atGate = trip === 'way' && morning.minute >= left + minutes
  const stopped = !ticket || urgent || (mustLeave && trip === 'home') || atGate || status === 'inside'

  useEffect(() => {
    if (stopped) return
    const timer = setInterval(() => setMorning(pass), read ? FAST : SLOW)
    return () => clearInterval(timer)
  }, [stopped, read])

  const again = () => { setMorning(newMorning()); setTrip('home'); setRead(false) }

  return (
    <>
      <p className="demo-bar"><span><b>{clock(line.now, line.timezone)}</b> Demo<i>, invented people</i></span><a href="/">End demo</a></p>
      <PatientView tripName="demo-trip" line={line} ticket={ticket} onTake={() => setMorning(takeNumber)}
        onTheWay={trip === 'way' ? ({
          arrived: atGate, title: atGate ? 'You have arrived' : 'You are on your way',
          text: atGate ? 'Scan the code, and the clinic knows that you are here.' : `${howLong(left + minutes - morning.minute)} to go. The line moves on without you standing in it.`,
        }) : undefined}
        beside={urgent && (
          <div className="tell" ref={toTheLine}>
            <p><b>The staff moved number 17 to the front.</b> In a paper line, somebody just walks past you. Here, everybody sees it, with the reason. Your time to leave moves too.</p>
            <button onClick={() => { setRead(true); toTheTop() }}>Go on</button>
          </div>
        )}>
        {!urgent && status === 'home' && mustLeave && trip === 'home' && (
          <button className="big" onClick={() => { setLeft(morning.minute); setTrip('way') }}>Leave home</button>
        )}
        {!urgent && atGate && status === 'home' && (
          <button className="big" onClick={() => { setMorning((m) => arrive(m, 14)); setTrip('gate') }}>Scan the code at the gate</button>
        )}
        {status === 'inside' && morning.arrivedAt !== null && morning.calledAt !== null && (
          <div className="tell" ref={intoView}>
            <p>You waited <b>{howLong(morning.calledAt - morning.arrivedAt)}</b> at the clinic. People who came at 8:00 to keep this place waited <b>{howLong(morning.calledAt)}</b>.</p>
            <div className="actions"><a className="button" href="/staff">Open a line for my clinic</a><button className="second" onClick={again}>Play it again</button></div>
          </div>
        )}
      </PatientView>
    </>
  )
}
