import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { Logo } from './Logo'
import { problem } from './line'
import { reasonOf } from './useLine'

/** A page with one paper card, for questions and forms. */
export function Sheet({ title, above, stub = ['First in line', '1'], children }: { title: string; above?: string; stub?: [string, string]; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · LeaveLater` })
  return (
    <div className="page is-new sheet-page">
      <Logo href="/" />
      <main className="sheet"><div className="stub" aria-hidden="true"><span>{stub[0]}</span><b>{stub[1]}</b></div>{above && <p className="clinic">{above}</p>}<h1>{title}</h1>{children}</main>
    </div>
  )
}

export function Box({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  return <dialog ref={box} onClose={onClose}>{children}</dialog>
}

export const Trouble = ({ text }: { text: string }) => (text ? <p className="trouble" role="alert">{text}</p> : null)

export function useForm(send: (form: FormData) => Promise<string | void>) {
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setTrouble('')
    try { setTrouble((await send(new FormData(event.currentTarget))) ?? '') } catch (error) { setTrouble(problem(reasonOf(error))) }
    setBusy(false)
  }
  return { busy, trouble, submit }
}
