import { lazy, Suspense } from 'react'

import { Find } from './Find'
import { Home } from './Home'
import { Message, Patient } from './Patient'

// Patients never download the part for the staff.
const Staff = lazy(() => import('./Staff'))
const Demo = lazy(() => import('./Demo'))

/** The address decides which screen opens. /c/abc12345 is the line of one clinic. */
export function App() {
  const path = location.pathname.replace(/\/$/, '')
  const clinic = /^\/c\/([0-9a-z]+)$/i.exec(path)?.[1]
  if (clinic) return <Patient code={clinic.toLowerCase()} />
  const staff = /^\/staff(?:\/(poster|password))?$/.exec(path)
  if (staff) return <Suspense fallback={<Message title="Opening…" />}><Staff page={staff[1] ?? 'desk'} /></Suspense>
  if (path === '/demo') return <Suspense fallback={<Message title="Opening…" />}><Demo /></Suspense>
  if (path === '/number') return <Find />
  if (path === '') return <Home />
  return <Message title="This page does not exist"><a className="button" href="/">Go to the front page</a></Message>
}
