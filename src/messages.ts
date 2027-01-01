import { hereBefore, leaveAt, statusNow, type Line, type Ticket } from './line.ts'

export type News = { key: string; title: string; text: string }

/** What is worth a message now. The key changes only when there is something new to do. */
export function news(line: Line, ticket: Ticket, trip: number): News | null {
  const status = statusNow(line, ticket)
  const text = `${line.clinic}, number ${ticket.number}`
  if (status === 'inside') return { key: `inside ${line.calledAt ?? ''}`, title: 'It’s your turn. Please go in.', text }
  if (status === 'closed') return { key: 'closed', title: 'Your number was closed', text }
  if (status === 'here' && hereBefore(line, ticket.number) === 0) return { key: 'next', title: 'You are next', text }
  if (status === 'home' && trip) {
    const now = Date.parse(line.now)
    if (leaveAt(line, ticket.number, trip, now) <= now) return { key: 'leave', title: 'Leave home now', text }
  }
  return null
}

/** An iPhone allows messages only after the page is added to the home screen. Then the button doesn't appear. */
export const canAsk = () => 'Notification' in window && 'serviceWorker' in navigator && Notification.permission !== 'denied'
export const areOn = () => 'Notification' in window && Notification.permission === 'granted'

export async function turnOn(): Promise<boolean> {
  try {
    // First the helper: a browser that can't run it should not ask the person for permission.
    await navigator.serviceWorker.register('/sw.js')
    return (await Notification.requestPermission()) === 'granted'
  } catch { return false }
}

export async function send({ key, title, text }: News) {
  navigator.vibrate?.([300, 150, 300])
  if (!document.hidden || !areOn()) return
  try {
    await navigator.serviceWorker.register('/sw.js')
    const worker = await navigator.serviceWorker.ready
    await worker.showNotification(title, { body: text, tag: 'leavelater', data: location.href, requireInteraction: key !== 'next' })
  } catch { /* the page itself always shows the same news */ }
}
