import { renderSVG } from 'uqr'

import { links, type Clinic } from './clinic'

/** One page for the gate. The same code works for people with a number and for people without one. */
export function Poster({ clinic }: { clinic: Clinic }) {
  const { gate } = links(clinic)
  return (
    <div className="poster">
      <nav><a className="text-link" href="/staff">Back to the line</a><button onClick={() => print()}>Print</button></nav>
      <article>
        <p className="name">{clinic.name}</p>
        <h1>You are here? Scan this.</h1>
        <div className="qr" role="img" aria-label="Code for the gate" dangerouslySetInnerHTML={{ __html: renderSVG(gate, { border: 2 }) }} />
        <ol>
          <li><b>Point your camera</b> at the code.</li>
          <li><b>See your number</b> and who is inside.</li>
        </ol>
        <p><b>No phone?</b> Ask for a number at the desk. Some numbers are kept for you.</p>
        <p className="urgent">In an emergency, don’t wait. Go straight to the emergency ward.</p>
      </article>
    </div>
  )
}
