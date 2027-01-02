import { useEffect, useRef, useState } from 'react'

import { forget, recall, remember } from './phone'

const place = (code: string) => `note.${code}`
export const forgetNote = (code: string) => forget(place(code))

/** What the patient wants to tell the doctor. It is never sent anywhere: only this phone keeps it. */
export function Note({ code }: { code: string }) {
  const [text, setText] = useState(() => recall(place(code)) ?? '')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (open) box.current?.focus() }, [open])

  function write(next: string) {
    setText(next)
    if (next.trim()) remember(place(code), next)
    else forgetNote(code)
  }

  if (!open && !text.trim()) return <section className="my-note"><button className="plain" onClick={() => setOpen(true)}>Write down what you want to tell the doctor</button></section>
  return (
    <section className="my-note">
      <h2 id="my-note">My note for the doctor</h2>
      {open ? <>
        <textarea ref={box} value={text} onChange={(event) => write(event.target.value)} rows={4} maxLength={1000} aria-labelledby="my-note" aria-describedby="my-note-private" />
        <p className="small">For example: what hurts, since when, and which medicine you take.</p>
      </> : <p className="written">{text}</p>}
      <p id="my-note-private" className="small"><b>Only this phone keeps it. The clinic doesn’t get it.</b> You see it again when it’s your turn.</p>
      <div className="two">
        {open ? <button onClick={() => setOpen(false)}>Done</button> : <button className="plain" onClick={() => setOpen(true)}>Change</button>}
        {text.trim() && <button className="plain" onClick={() => { write(''); setOpen(false) }}>Delete</button>}
      </div>
    </section>
  )
}

/** With the doctor: the note is large, to read it out or to show it. */
export function NoteNow({ code }: { code: string }) {
  const text = recall(place(code))
  return text ? <section className="my-note now"><h2>Tell the doctor</h2><p className="written">{text}</p></section> : null
}
