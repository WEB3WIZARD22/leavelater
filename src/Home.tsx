import { clock, sentence, type Entry } from './line'

const example: Entry[] = [
  { at: '2027-01-04T08:12:00Z', kind: 'forward', number: 31, reason: 'urgent' },
  { at: '2027-01-04T08:04:00Z', kind: 'back', number: 5, reason: 'late' },
  { at: '2027-01-04T07:51:00Z', kind: 'desk', number: 12, reason: null },
]

export function Home() {
  return (
    <div className="page home">
      <header className="band top hero">
        <div>
          <p className="clinic">LeaveLater</p>
          <h1>Wait at home. Nobody jumps the line in secret.</h1>
          <p>An honest waiting line for clinics. Take a number on your phone, leave when your turn is near, and see every change in the line.</p>
          <div className="actions">
            <a className="button big" href="/demo">Try a busy morning</a>
            <a className="button second" href="/staff">Open a line for my clinic</a>
          </div>
          <p className="small">The demo takes about a minute. You need no account.</p>
        </div>
        <div className="ticket" aria-hidden="true"><span>Your number</span><strong>14</strong><span>Leave home at about 9:10 am</span></div>
      </header>

      <main>
        <section className="band">
          <h2>How it works</h2>
          <ol className="steps">
            <li><b>Take a number at home</b><span>Open the clinic’s link. You give no name and no phone number.</span></li>
            <li><b>Leave when your phone says so</b><span>It counts the people before you, and how fast the line moves today.</span></li>
            <li><b>Scan the code at the gate</b><span>Only people who are really there are called. If somebody is absent, the next person goes in.</span></li>
          </ol>
        </section>

        <section className="band honest">
          <h2>Every change is written down, for everybody</h2>
          <p>A very sick person must go first. So the staff can move somebody, but they have to give a reason, and every phone in the line shows it.</p>
          <ul className="record">{example.map((r) => <li key={r.at}><time>{clock(r.at, 'Africa/Lagos')}</time><span>{sentence(r)}</span></li>)}</ul>
          <p className="small">An example. Nobody can change or delete this list, not even the clinic.</p>
        </section>

        <section className="band">
          <h2>People without a smartphone are not pushed out</h2>
          <p>Every third number is kept for people who come in person. They get it at the desk, on a piece of paper.</p>
          <h2>What we can’t promise</h2>
          <ul className="plain-list">
            <li>Staff can still let somebody into the room without the app. But then the number on your phone doesn’t match, and you can ask.</li>
            <li>The time to leave is a guess. It gets better during the day.</li>
            <li>LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.</li>
          </ul>
        </section>

        <section className="band last">
          <h2>For clinics: free, and ready in two minutes</h2>
          <p>Make an account, share one link on WhatsApp, and print one poster for the gate. Then press one button all day: Next.</p>
          <a className="button" href="/staff">Open a line for my clinic</a>
        </section>
      </main>
    </div>
  )
}
