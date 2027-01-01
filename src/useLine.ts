import { useCallback, useEffect, useRef, useState } from 'react'

import { call, CallError } from './call'
import { nextLook, statusNow, type Line, type NextDay, type Ticket } from './line'
import { areOn } from './messages'
import { phoneCode, recall, remember } from './phone'

export const backend = { url: __BACKEND_URL__, key: __BACKEND_KEY__ }

type Saved = { line: Line | null; ticket: Ticket | null; later?: NextDay | null; at: number }

function saved(code: string): Saved | null {
  try {
    const known = JSON.parse(recall(`line.${code}`) ?? 'null') as Saved | null
    return known && Date.now() - known.at < 12 * 3600_000 ? known : null
  } catch { return null }
}

/** The line of one clinic and this phone's number. It looks for news while the page is open on the screen. */
export function useLine(code: string) {
  const [state, setState] = useState<Saved | null>(() => saved(code))
  const [missing, setMissing] = useState(false)
  const [offline, setOffline] = useState(false)
  const latest = useRef(state)
  const asked = useRef(false)

  const keep = useCallback((line: Line | null, ticket: Ticket | null, later: NextDay | null = null) => {
    const next = { line, ticket, later, at: Date.now() }
    latest.current = next
    remember(`line.${code}`, JSON.stringify(next))
    setState(next)
    setOffline(false)
  }, [code])

  const look = useCallback(async () => {
    try {
      const line = await call<Line | null>(backend, 'get_line', { clinic_code: code })
      setMissing(line === null)
      // The number is asked for once. After that, the public line already tells us everything about it.
      const known = latest.current?.ticket && latest.current.line?.day === line?.day && latest.current.ticket.check ? latest.current.ticket : null
      const ticket = known ?? (line?.day
        ? await call<Ticket | null>(backend, 'my_number', { clinic_code: code, phone: phoneCode() }) : null)
      // Did the clinic give this phone another day? We ask when the page opens, and then only if there is such a day.
      const maybe = line && (ticket ? line.day && statusNow(line, ticket) === 'moved' : !asked.current || latest.current?.later)
      const later = maybe ? await call<NextDay | null>(backend, 'my_next_day', { clinic_code: code, phone: phoneCode() }) : null
      asked.current = true
      keep(line, ticket, later)
    } catch { setOffline(true) }
  }, [code, keep])

  /** Presses a button for this phone. It throws the reason when the database says no. */
  const press = useCallback(async (name: string, extra: object = {}) => {
    const ticket = await call<Ticket>(backend, name, { clinic_code: code, phone: phoneCode(), ...extra })
    const line = await call<Line | null>(backend, 'get_line', { clinic_code: code })
    keep(line, ticket)
  }, [code, keep])

  /** "I can't come on the new day." */
  const giveBackLater = useCallback(async () => {
    await call(backend, 'give_back_next_day', { clinic_code: code, phone: phoneCode() })
    keep(latest.current?.line ?? null, latest.current?.ticket ?? null)
  }, [code, keep])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const round = async () => {
      clearTimeout(timer)
      // Behind another app, it only looks when the person asked for messages and still has something to wait for.
      const { line, ticket } = latest.current ?? {}
      const waiting = line?.day && ticket && ['home', 'here'].includes(statusNow(line, ticket))
      if (document.hidden && !(areOn() && waiting)) return
      await look()
      if (stopped) return
      const wait = latest.current?.later ? 120_000 : nextLook(latest.current?.line ?? null, latest.current?.ticket ?? null)
      timer = setTimeout(round, wait * (0.85 + Math.random() * 0.3))
    }
    void round()
    document.addEventListener('visibilitychange', round)
    window.addEventListener('online', round)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', round)
      window.removeEventListener('online', round)
    }
  }, [look])

  return { line: state?.line ?? null, ticket: state?.ticket ?? null, later: state?.later ?? null, giveBackLater, at: state?.at ?? 0, missing, offline, look, press }
}

export const reasonOf = (error: unknown) => (error instanceof CallError ? error.message : 'no_answer')
