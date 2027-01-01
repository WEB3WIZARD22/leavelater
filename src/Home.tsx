import { useEffect, useRef, useState } from 'react'

import { Logo } from './Logo'
import { Strip, type Row } from './Strip'

const line: Row[] = [
  { number: 10, look: 'inside', text: 'Inside now' },
  { number: 11, look: 'here', text: 'At the clinic' },
  { number: 12, look: 'here', text: 'At the clinic' },
  { number: 13, look: 'home', text: 'Not here yet' },
  { number: 14, look: 'me', text: 'You' },
]
const late: Row = { number: 16, look: 'here', text: 'At the clinic' }
const first = [...line, late]
const then = [line[0], { ...late, note: 'Moved to the front: urgent care' }, ...line.slice(1)]

export function Home() {
  const box = useRef<HTMLDivElement>(null)
  const [jumped, setJumped] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  // Number 16 goes to the front once, when the visitor can see the whole line.
  useEffect(() => {
    let timer = 0
    const eye = new IntersectionObserver(([seen]) => {
      if (!seen.isIntersecting) return
      eye.disconnect()
      timer = window.setTimeout(() => setJumped(true), 400)
    }, { threshold: 0.5 })
    eye.observe(box.current!.querySelector('.strip')!)
    return () => { eye.disconnect(); clearTimeout(timer) }
  }, [])

  return (
    <div className="home">
      <header className="wide hero">
        <nav><Logo /></nav>
        <div className="say">
          <h1>Wait at home. <span>Nobody jumps the line in secret.</span></h1>
          <p>Take a clinic number on your phone. Leave when your turn is near.</p>
          <div className="doors">
            <a className="button" href="/number">I’m a patient<span>Choose your clinic. No account.</span></a>
            <a className="button second" href="/staff">I work at a clinic<span>Open a line. Free account.</span></a>
          </div>
          <a className="text-link" href="/demo">New here? See a one-minute example</a>
        </div>
        <div className="ticket" aria-hidden="true"><span>Your number</span><strong>14</strong><span>Leave home at about 9:10 am</span></div>
      </header>

      <main>
        <section className="wide shown">
          <div className="say">
            <h2>You see it when somebody goes first.</h2>
            <p>A very sick person must go first. So the staff can move somebody, but they must give a reason, and every phone in the line shows it.</p>
            <p><b>Nobody can delete this record, not even the clinic.</b></p>
          </div>
          <div ref={box} className="roll">
            <Strip rows={jumped ? then : first} label="An example of a line. Number 16 was moved to the front because of urgent care." />
            <p className={jumped ? 'stamp on' : 'stamp'}><time>8:52 am</time> Number 16 moved to the front. Reason: urgent care.</p>
          </div>
        </section>

        <section className="wide how">
          <details>
            <summary><h2>How it works</h2></summary>
            <ol className="steps">
              <li><b>Take a number at home</b><span>Choose your clinic and press one button. No account, no name.</span></li>
              <li><b>Leave when your phone says so</b><span>It knows how fast the line moves today.</span></li>
              <li><b>Scan the code at the gate</b><span>If somebody is absent, the next person goes in.</span></li>
            </ol>
          </details>
          <details>
            <summary><h2>No smartphone?</h2></summary>
            <p>Come to the clinic and ask for a number at the desk. Every third number is kept for people who come in person.</p>
          </details>
          <details>
            <summary><h2>Can somebody take my number?</h2></summary>
            <p>No. Your phone shows a secret code with your number. Only the clinic’s desk sees the same code. When you are called, you say it.</p>
          </details>
          <details>
            <summary><h2>What if the clinic can’t see me today?</h2></summary>
            <p>The clinic moves the whole line to another day. You keep your place, and your phone shows the new day and time when you open the page.</p>
          </details>
          <details>
            <summary><h2>What we can’t promise</h2></summary>
            <ul>
              <li>Staff can still let somebody into the room without the app. But then the number on your phone doesn’t match, and you can ask.</li>
              <li>The time to leave is a guess. It gets better during the day.</li>
            </ul>
          </details>
        </section>

        <section className="wide clinics">
          <div className="say">
            <h2>For clinics: free, and ready in two minutes</h2>
            <p>Share one link, print one poster, and press one button all day: Next.</p>
            <a className="button" href="/staff">Open a line for my clinic</a>
          </div>
          <figure aria-hidden="true"><div className="small-desk"><span>Inside now</span><strong>16</strong><b>Next: 17</b></div><figcaption>The clinic’s screen</figcaption></figure>
        </section>
      </main>

      <footer className="wide">
        <p>LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.</p>
        <a href="https://github.com/WEB3WIZARD22/leavelater">The code is open</a>
      </footer>
    </div>
  )
}
