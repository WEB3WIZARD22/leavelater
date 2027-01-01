import { Patient } from './Patient'

/** The address decides which screen opens. /c/abc12345 is the line of one clinic. */
export function App() {
  const clinic = /^\/c\/([0-9a-z]+)\/?$/i.exec(location.pathname)?.[1]
  if (clinic) return <Patient code={clinic.toLowerCase()} />
  return (
    <div className="page is-new">
      <header className="band top">
        <h1>LeaveLater</h1>
        <p>An honest waiting line for clinics.</p>
        <p>We are still building it.</p>
      </header>
    </div>
  )
}
