// 100 phones press "Get my number" at the same moment, on the real online test address.
// Run: node tests/online/hundred.mjs   (needs "aws login" first)
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { call as appCall } from '../../src/call.ts'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

process.env.AWS_REGION ??= 'eu-west-1'
const info = JSON.parse(execFileSync('aws', ['amplifygen3', 'backend', 'info', '-e', 'preview', '--output', 'json'], { encoding: 'utf8' }))
const url = info.BackendUrl
const headers = { apikey: info.PublishableKey, 'content-type': 'application/json' }

async function call(name, body) {
  const start = performance.now()
  const answer = await fetch(`${url}/rest/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(body) })
  const text = await answer.text()
  return { status: answer.status, body: text ? JSON.parse(text) : null, ms: performance.now() - start }
}
const check = (good, what) => { console.log(good ? 'PASS' : 'FAIL', what); if (!good) process.exitCode = 1 }

// A new test clinic with 180 numbers: 120 for phones and 60 for the desk.
const server = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })
const clinic = await server.from('clinics').insert({ name: 'Test clinic (100 phones)' }).select('id, code, gate_code').single()
if (clinic.error) throw new Error(JSON.stringify(clinic.error))
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date())
const opened = await server.from('lines').insert({ clinic_id: clinic.data.id, day, size: 180, minutes: 8 }).select('id').single()
if (opened.error) throw new Error(JSON.stringify(opened.error))
const code = clinic.data.code

const phones = Array.from({ length: 100 }, () => randomUUID())
const times = []
const start = performance.now()
// The same code that the patient's page uses, so a busy database means "wait a moment", not "no number".
const answers = await Promise.all(phones.map((phone) =>
  appCall({ url, key: info.PublishableKey }, 'take_number', { clinic_code: code, phone })
    .then((body) => ({ status: 200, body }), (error) => ({ status: error.status, body: { message: error.message } }))
    .finally(() => times.push(performance.now() - start))))
times.sort((a, b) => a - b)
console.log(`half of the phones had a number after ${(times[49] / 1000).toFixed(1)} s, the last one after ${(times[99] / 1000).toFixed(1)} s`)
const statuses = {}
for (const a of answers) statuses[a.status] = (statuses[a.status] ?? 0) + 1
console.log('answers:', statuses, answers.find((a) => a.status !== 200)?.body ?? '')

const numbers = answers.filter((a) => a.status === 200).map((a) => a.body.number).sort((a, b) => a - b)
const expected = Array.from({ length: 180 }, (_, i) => i + 1).filter((n) => n % 3).slice(0, 100)
check(numbers.length === 100, 'all 100 phones got a number')
check(new Set(numbers).size === numbers.length, 'nobody got the same number')
check(JSON.stringify(numbers) === JSON.stringify(expected), 'no number was skipped, and none of the kept numbers was given')
const again = await call('take_number', { clinic_code: code, phone: phones[0] })
check(again.body.number === answers[0].body.number, 'the same phone gets the same number again')

const shown = await call('get_line', { clinic_code: code })
check(shown.body.waiting.length === 100, 'the public page shows 100 people')
const stranger = await call('next_number', { after: null })
check(stranger.status === 401 || stranger.status === 403, `a stranger can't press Next (${stranger.status})`)
check(answers.every((a) => a.body.check >= 1000 && a.body.check <= 9999), 'every phone got a secret code')
check(!JSON.stringify(shown.body).includes('"check"'), 'the public page shows no secret code')
for (const [name, body] of [['desk_checks', {}], ['move_day', { to_day: '2027-03-01', starts: '08:00' }], ['pause_line', { until: '23:30' }]]) {
  const answer = await call(name, body)
  check(answer.status === 401 || answer.status === 403, `a stranger can't use "${name}" (${answer.status})`)
}
const later = await call('my_next_day', { clinic_code: code, phone: phones[0] })
check(later.status === 200 && later.body === null, 'no new day for somebody who was not moved')
const list = await call('list_clinics', {})
check(list.status === 200 && list.body.some((c) => c.code === code && c.state === 'open' && c.waiting === 100), 'the clinic is in the list: open, 100 people waiting')
check(list.body.every((c) => Object.keys(c).join() === 'name,code,state,waiting'), 'the list has only the name, the code and the state')
const hide = await call('show_in_list', { show: false })
check(hide.status === 401 || hide.status === 403, `a stranger can't hide a clinic (${hide.status})`)
for (const table of ['clinics', 'lines', 'tickets', 'records']) {
  const read = await fetch(`${url}/rest/${table}?limit=1`, { headers })
  check(read.status === 401, `a stranger can't read the table "${table}" (${read.status})`)
}
const given = await server.from('tickets').select('id, number, place').eq('line_id', opened.data.id).eq('number', answers[0].body.number).single()
check(given.data && Number(given.data.place) === answers[0].body.number, 'our own server can read a number')
for (const [what, act] of [
  ['move somebody', (t) => t.from('tickets').update({ place: 0.1 }).eq('id', given.data?.id ?? 0)],
  ['delete a number', (t) => t.from('tickets').delete().eq('id', given.data?.id ?? 0)],
  ['delete the record', (t) => t.from('records').delete().eq('line_id', opened.data.id)],
  ['invent a record', (t) => t.from('records').insert({ line_id: opened.data.id, kind: 'forward' })],
]) {
  const { error } = await act(server)
  check(Boolean(error), `even our own server can't ${what} (${error?.message ?? 'it worked!'})`)
}
const gate = await call('i_am_here', { clinic_code: code, phone: phones[0], gate: 'wrong' })
check(gate.status === 400 && gate.body.message === 'wrong_gate_code', 'a wrong gate code is refused')
const arrived = await call('i_am_here', { clinic_code: code, phone: phones[0], gate: clinic.data.gate_code })
check(arrived.body.status === 'here', 'the right gate code is accepted')
console.log(`The test clinic: /c/${code}#gate-${clinic.data.gate_code}`)
