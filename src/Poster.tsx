import { useEffect } from 'react'
import { renderSVG } from 'uqr'

import { Logo } from './Logo'
import { readable } from './code'
import { links, type Clinic } from './clinic'

/** One page for the gate. The same code works for people with a number and for people without one. */
export function Poster({ clinic }: { clinic: Clinic }) {
  const { gate } = links(clinic)
  useEffect(() => { document.title = `Gate poster · ${clinic.name}` })
  return (
    <div className="poster">
      <nav><a className="text-link" href="/staff">Back to the line</a><button onClick={() => print()}>Print</button></nav>
      <article className={clinic.name.length > 32 ? 'long' : undefined}>
        <div className="sign"><p className="name">{clinic.name}</p><h1><span className="together">Are you here?</span> <span className="together">Scan this.</span></h1></div>
        <div className="qr" role="img" aria-label="Code for the gate" dangerouslySetInnerHTML={{ __html: renderSVG(gate, { border: 2 }) }} />
        <div className="steps-here">
        <ol>
          <li><b>Point your camera</b> at the code.</li>
          <li><b>See your number</b> and who is inside.</li>
        </ol>
        <p><b>No camera?</b> Open {location.host} and type the clinic code <b className="together">{readable(clinic.code)}</b></p>
        <p><b>No phone?</b> Ask for a number at the desk. Some numbers are kept for you.</p>
        </div>
        <p className="urgent">In an emergency, don’t wait. Go straight to the emergency ward.</p>
        <Logo />
      </article>
    </div>
  )
}
