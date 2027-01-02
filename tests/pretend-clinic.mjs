// A pretend clinic on this computer, with the real rules, to try the pages without internet.
// Run: node tests/pretend-clinic.mjs   It answers on port 5191, like the real database does online.
// With ZONE=Asia/Tokyo in front, the clinic is in another time zone. So it can be morning there at any time.
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const folder = new URL('../migrations/', import.meta.url)
const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth."user" (id text primary key); insert into auth."user" values ('bisi');
  create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('test.uid', true), '') $$;`)
for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(new URL(file, folder), 'utf8'))

// "Bearer bisi" plays the receptionist. Everybody else is a phone.
let turn = Promise.resolve()
const run = (name, args, who) => (turn = turn.catch(() => {}).then(async () => {
  const keys = Object.keys(args)
  if (![name, ...keys].every((word) => /^[a-z_]+$/.test(word))) throw new Error('wrong_name')
  await db.query(`select set_config('test.uid', $1, false)`, [who])
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}`)
  try {
    const sql = `select public.${name}(${keys.map((key, i) => `${key} => $${i + 1}`).join(', ')}) as answer`
    return (await db.query(sql, Object.values(args))).rows[0].answer
  } finally { await db.exec('reset role') }
}))

const clinic = await run('create_clinic', { name: 'Hope Clinic (test)', timezone: process.env.ZONE ?? 'Africa/Lagos' }, 'bisi')
await db.exec(`update clinics set code = 'hope', gate_code = 'abc123'`)
await run('open_line', { size: 60, minutes: 8 }, 'bisi')
// Other clinics for the list. Nobody works there, so they are not open.
await db.exec(`insert into clinics (name) select unnest(array['Mercy Clinic', 'Peace Health Centre', 'Ade Memorial Clinic', 'Sunrise Women and Children Clinic Ikeja', 'Mercy Clinic', 'Good Shepherd', 'Hope Dental', 'Unity Clinic', 'Zion Clinic'])`)

// A very small stand-in for the sign-in of AWS Amplify. Any password works here, so it must never be used online.
const accounts = new Map([['bisi@example.com', 'bisi']])
const sessions = new Map()
const session = (token) => {
  const who = sessions.get(token)
  const day = 86_400_000
  const user = { id: who.id, email: who.email, name: 'Reception', emailVerified: false, createdAt: new Date(), updatedAt: new Date() }
  return { token, user, session: { id: token, token, userId: who.id, expiresAt: new Date(Date.now() + day), createdAt: new Date(), updatedAt: new Date() } }
}
const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const jwt = (id) => `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub: id, role: 'authenticated', iat: Date.now() / 1000 | 0, exp: (Date.now() / 1000 | 0) + 900 })}.test`

async function signIn(path, body, token) {
  if (path === '/auth/sign-up/email' || path === '/auth/sign-in/email') {
    const known = accounts.get(body.email)
    if (path.includes('up') && known) return [422, { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', message: 'exists' }]
    if (path.includes('in/') && !known) return [401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'wrong' }]
    const id = known ?? randomUUID()
    accounts.set(body.email, id)
    await db.query('insert into auth."user" values ($1) on conflict do nothing', [id])
    const fresh = randomUUID()
    sessions.set(fresh, { id, email: body.email })
    return [200, session(fresh), `session=${fresh}; Path=/; HttpOnly; SameSite=Lax`]
  }
  if (path === '/auth/request-password-reset') {
    console.log(`The email would have this link: ${body.redirectTo}?token=test-${Buffer.from(body.email).toString('hex')}`)
    return [200, { status: true }]
  }
  if (path === '/auth/reset-password') {
    const known = accounts.has(Buffer.from(String(body.token).replace('test-', ''), 'hex').toString())
    return known ? [200, { status: true }] : [400, { code: 'INVALID_TOKEN', message: 'old' }]
  }
  if (path === '/auth/sign-out') { sessions.delete(token); return [200, { success: true }, 'session=; Path=/; Max-Age=0'] }
  if (path === '/auth/get-session') return [200, sessions.has(token) ? session(token) : null]
  if (path === '/auth/token') return sessions.has(token) ? [200, { token: jwt(sessions.get(token).id) }] : [401, { code: 'UNAUTHORIZED' }]
  return [404, { code: 'NOT_FOUND' }]
}

function whoAsks(authorization = '') {
  if (authorization === 'Bearer bisi') return 'bisi'
  try { return JSON.parse(Buffer.from(authorization.split('.')[1], 'base64url')).sub ?? '' } catch { return '' }
}

createServer(async (request, answer) => {
  const headers = {
    'access-control-allow-origin': request.headers.origin ?? '*', 'access-control-allow-credentials': 'true',
    'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*', 'content-type': 'application/json',
  }
  if (request.method === 'OPTIONS') return answer.writeHead(204, headers).end()
  let text = ''
  for await (const piece of request) text += piece
  const path = request.url.split('?')[0]
  try {
    // Jump to the next day: start with ZONE=America/Los_Angeles in the morning, where it is still yesterday.
    if (path === '/tomorrow') { await db.exec(`update clinics set timezone = 'Africa/Lagos'`); return answer.writeHead(200, headers).end('{}') }
    if (path.startsWith('/auth/')) {
      const token = /session=([^;]+)/.exec(request.headers.cookie ?? '')?.[1]
      const [status, body, cookie] = await signIn(path, JSON.parse(text || '{}'), token)
      if (status === 404) console.log('not in the stand-in:', request.method, path)
      return answer.writeHead(status, cookie ? { ...headers, 'set-cookie': cookie } : headers).end(JSON.stringify(body))
    }
    const result = await run(path.split('/').pop(), JSON.parse(text || '{}'), whoAsks(request.headers.authorization))
    answer.writeHead(200, headers).end(JSON.stringify(result))
  } catch (error) { answer.writeHead(400, headers).end(JSON.stringify({ message: error.message })) }
}).listen(5191, '127.0.0.1', () => console.log(`${clinic.name}: http://localhost:5190/c/hope   gate: http://localhost:5190/c/hope#gate-abc123
Staff: http://localhost:5190/staff   bisi@example.com, any password`))
