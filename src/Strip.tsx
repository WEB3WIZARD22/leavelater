import { useLayoutEffect, useRef, type ReactNode } from 'react'

import { before, moveOf, type Line } from './line'

export type Row = { number: number | null; text: ReactNode; look: 'inside' | 'here' | 'home' | 'me' | 'more'; note?: string; extra?: ReactNode }

/**
 * The line as one strip of paper tickets. Whoever is at the top goes in first.
 * When somebody is moved, the ticket really slides to its new place, so nobody has to read about it.
 */
export function Strip({ rows, label }: { rows: Row[]; label: string }) {
  const list = useRef<HTMLOListElement>(null)
  const places = useRef<Map<string, number> | null>(null)

  useLayoutEffect(() => {
    const was = places.current
    const now = new Map<string, number>()
    const items = [...(list.current?.children ?? [])] as HTMLElement[]
    for (const item of items) now.set(item.dataset.key!, item.offsetTop)
    places.current = now
    if (!was || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const fresh = (item: HTMLElement) => !was.has(item.dataset.key!) && item.classList.contains('moved')
    // The page may still scroll to the strip. So a jump starts a little later.
    const delay = items.some(fresh) ? 700 : 0
    for (const item of items) {
      const from = was.get(item.dataset.key!) ?? (fresh(item) ? list.current!.offsetHeight : undefined)
      if (from === undefined || from === item.offsetTop) continue
      item.animate([{ transform: `translateY(${from - item.offsetTop}px)` }, { transform: 'none' }], { duration: 700, delay, fill: 'backwards', easing: 'cubic-bezier(.3, .9, .3, 1)' })
    }
  }, [rows])

  return (
    <ol className="strip" ref={list} aria-label={label}>
      {rows.map(({ number, text, look, note, extra }) => (
        <li key={number ?? look} data-key={number ?? look} className={`${look}${note ? ' moved' : ''}`}>
          <b>{number ?? ''}</b>
          <span>{text}{note && <em>{note}</em>}</span>
          {extra}
        </li>
      ))}
    </ol>
  )
}

/** The rows for a patient: who is inside, the next people, and you. The whole line only when somebody asks for it. */
export function rowsOf(line: Line, mine: number | null, all: boolean): Row[] {
  const rows = line.waiting.map(({ number, here }): Row => ({
    number, look: number === mine ? 'me' : here ? 'here' : 'home', note: moveOf(line, number),
    text: number === mine ? 'You' : here ? 'At the clinic' : 'Not here yet',
  }))
  const inside: Row[] = line.inside === null ? [] : [{ number: line.inside, look: 'inside', text: line.inside === mine ? 'You are inside' : 'Inside now' }]
  if (all) return [...inside, ...rows]
  const ahead = mine === null ? rows.length : before(line, mine)
  const shown = ahead > 4 ? 3 : ahead
  const more: Row[] = ahead > shown ? [{ number: null, look: 'more', text: ahead - shown === 1 ? '1 more person' : `${ahead - shown} more people` }] : []
  return [...inside, ...rows.slice(0, shown), ...more, ...(mine === null ? [] : rows.slice(ahead, ahead + 1))]
}
