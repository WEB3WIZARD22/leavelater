import { useEffect, useState } from 'react'

import { clock, howLong, leaveAt, statusNow } from './line'
import { arrive, asLine, asTicket, newMorning, pass, takeNumber } from './morning'
import { PatientView } from './Patient'
import { recall, remember } from './phone'

const TICK = 480 // milliseconds for one minute of the morning

/** On a small phone the message could be below the screen, and the clock has stopped for it. */
const intoView = (box: HTMLElement | null) => box?.scrollIntoView({ block: 'nearest' })

/** A whole morning in about a minute. The clock stops whenever the visitor has something to read or to press. */
export default function Demo() {
  const [morning, setMorning] = useState(newMorning)
  const [trip, setTrip] = useState<'home' | 'way' | 'gate'>('home')
  const [left, setLeft] = useState(0)
  const [read, setRead] = useState(false)
  const [length] = useState(() => {
    if (!recall('trip')) remember('trip', '30')
    return Number(recall('trip'))
  })

  const line = asLine(morning)
  const ticket = asTicket(morning)
  const status = ticket && statusNow(line, ticket)
  const minutes = Number(recall('trip')) || length
  const mustLeave = Boolean(ticket && trip === 'home' && leaveAt(line, ticket.number, minutes, Date.parse(line.now)) <= Date.parse(line.now))
  const urgent = morning.happened.includes('urgent') && !read
  const atGate = trip === 'way' && morning.minute >= left + minutes
  const stopped = !ticket || urgent || (mustLeave && trip === 'home') || atGate || status === 'inside'

  useEffect(() => {
    if (stopped) return
    const timer = setInterval(() => setMorning(pass), TICK)
    return () => clearInterval(timer)
  }, [stopped])

  const again = () => { setMorning(newMorning()); setTrip('home'); setRead(false) }

  return (
    <>
      <p className="demo-bar"><span><b>{clock(line.now, line.timezone)}</b> This is a demo. The clinic and the people are invented.</span><a href="/">Leave the demo</a></p>
      <PatientView line={line} ticket={ticket} onTake={() => setMorning(takeNumber)}
        onTheWay={trip === 'way' ? (atGate ? 'You are at the clinic now.' : `${howLong(left + minutes - morning.minute)} to go. The line moves on without you standing in it.`) : undefined}>
        {urgent && (
          <div className="tell" ref={intoView}>
            <p><b>The staff moved number 17 to the front.</b> In a paper line you would only see somebody walk past you. Here, everybody in the line sees it, with the reason.</p>
            <button onClick={() => setRead(true)}>Go on</button>
          </div>
        )}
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
