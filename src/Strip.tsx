import { useLayoutEffect, useRef, type ReactNode } from 'react'

import { before, moveOf, type Line } from './line'

export type Row = { number: number | null; text: ReactNode; look: 'inside' | 'here' | 'home' | 'me' | 'more'; note?: string; extra?: ReactNode }

const JUMP = 2100 // milliseconds; the styles wait for it too
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The line as one strip of paper tickets. Whoever is at the top goes in first.
 * When somebody is moved, the ticket is lifted, slides to its new place and is put down. Nobody has to read about it.
 */
export function Strip({ rows, label }: { rows: Row[]; label: string }) {
  const list = useRef<HTMLOListElement>(null)
  const places = useRef<Map<string, number> | null>(null)

  useLayoutEffect(() => {
    const was = places.current
    const items = [...(list.current?.children ?? [])] as HTMLElement[]
    places.current = new Map(items.map((item) => [item.dataset.key!, item.offsetTop]))
    if (!was || calm()) return
    const jumps = (item: HTMLElement) => item.classList.contains('moved') && (was.get(item.dataset.key!) ?? Infinity) > item.offsetTop + item.offsetHeight
    const somebody = items.some(jumps)
    for (const item of items) {
      const jump = jumps(item)
      const from = was.get(item.dataset.key!) ?? (jump ? list.current!.offsetHeight : undefined)
      if (from === undefined || from === item.offsetTop) continue
      const far = from - item.offsetTop
      if (jump) {
        const up = '0 6px 0 #16231f4d'
        const at = (y: number, offset: number, easing = 'ease-in-out') => ({ transform: `translateY(${y}px) scale(1.03)`, boxShadow: up, offset, easing })
        // The ticket passes over "You" slowly. That is the moment that a paper line hides.
        const you = items.find((other) => other.classList.contains('me') && other !== item)
        const youWas = you && was.get(you.dataset.key!)
        const passes = youWas !== undefined && from > youWas && item.offsetTop < youWas
        item.animate([
          { transform: `translateY(${far}px)`, boxShadow: '0 0 0 #16231f00', easing: 'ease-out' },
          at(far, 0.08),
          ...(passes ? [at(youWas - item.offsetTop + you!.offsetHeight * 0.45, 0.28, 'linear'), at(youWas - item.offsetTop - you!.offsetHeight * 0.45, 0.6)] : []),
          at(0, 0.92, 'ease-in'),
          { transform: 'none', boxShadow: '0 0 0 #16231f00' },
        ], JUMP)
        item.querySelector('em')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: JUMP, fill: 'backwards' })
      } else {
        item.animate([{ transform: `translateY(${far}px)` }, { transform: 'none' }], { duration: somebody ? 800 : 500, delay: somebody ? JUMP * 0.5 : 0, fill: 'backwards', easing: 'cubic-bezier(.45, 0, .2, 1)' })
      }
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
  // A ticket that was moved into the first rows gets a row of its own, so no other ticket disappears when it arrives.
  const wanted = 3 + rows.slice(0, 3).filter((row) => row.note).length
  const shown = ahead > wanted + 1 ? wanted : ahead
  const more: Row[] = ahead > shown ? [{ number: null, look: 'more', text: `${ahead - shown} more people` }] : []
  return [...inside, ...rows.slice(0, shown), ...more, ...(mine === null ? [] : rows.slice(ahead, ahead + 1))]
}
