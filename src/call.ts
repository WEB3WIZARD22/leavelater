// Calls one function of the database. When too many phones ask at the same moment, the database says "busy" before it
// does anything. Then we wait a little and ask again, so the patient only sees that it takes a few seconds longer.

export type Backend = { url: string; key: string }

export class CallError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export async function call<T>(
  backend: Backend, name: string, body: object = {}, token?: string, patience = 45_000,
): Promise<T> {
  const giveUp = Date.now() + patience
  for (let attempt = 0; ; attempt++) {
    const answer = await fetch(`${backend.url}/rest/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: backend.key,
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
    const text = await answer.text()
    if (answer.ok) return (text ? JSON.parse(text) : null) as T

    const busy = answer.status === 429
    const asked = Number(answer.headers.get('retry-after')) * 1000 || 0
    // Every phone waits a different time. If they all came back together, it would be just as busy again.
    const wait = asked + Math.random() * Math.min(8000, 1000 * 2 ** attempt)
    if (busy && Date.now() + wait < giveUp) {
      await pause(wait)
      continue
    }
    let message = 'no_answer'
    try { message = JSON.parse(text).message ?? message } catch { /* the answer was not ours */ }
    throw new CallError(busy ? 'busy' : message, answer.status)
  }
}
