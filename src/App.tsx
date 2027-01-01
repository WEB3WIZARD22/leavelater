import { lazy, Suspense } from 'react'

import { Message, Patient } from './Patient'

// Patients never download the part for the staff.
const Staff = lazy(() => import('./Staff'))

/** The address decides which screen opens. /c/abc12345 is the line of one clinic. */
export function App() {
  const path = location.pathname.replace(/\/$/, '')
  const clinic = /^\/c\/([0-9a-z]+)$/i.exec(path)?.[1]
  if (clinic) return <Patient code={clinic.toLowerCase()} />
  if (path === '/staff' || path === '/staff/poster') {
    return <Suspense fallback={<Message title="Opening…" />}><Staff poster={path.endsWith('poster')} /></Suspense>
  }
  return (
    <Message title="LeaveLater">
      <p>An honest waiting line for clinics. We are still building it.</p>
      <a className="button" href="/staff">Open a line for my clinic</a>
    </Message>
  )
}
