// A pretend clinic on this computer, with the real rules, to try the pages without internet.
// Run: node tests/pretend-clinic.mjs   It answers on port 5191, like the real database does online.
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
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

const clinic = await run('create_clinic', { name: 'Hope Clinic (test)', timezone: 'Africa/Lagos' }, 'bisi')
await db.exec(`update clinics set code = 'hope', gate_code = 'abc123'`)
await run('open_line', { size: 60, minutes: 8 }, 'bisi')

createServer(async (request, answer) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }
  if (request.method === 'OPTIONS') return answer.writeHead(204, headers).end()
  let text = ''
  for await (const part of request) text += part
  const who = request.headers.authorization === 'Bearer bisi' ? 'bisi' : ''
  try {
    const result = await run(request.url.split('/').pop(), JSON.parse(text || '{}'), who)
    answer.writeHead(200, headers).end(JSON.stringify(result))
  } catch (error) { answer.writeHead(400, headers).end(JSON.stringify({ message: error.message })) }
}).listen(5191, '127.0.0.1', () => console.log(`${clinic.name}: http://localhost:5190/c/hope   gate: http://localhost:5190/c/hope#gate-abc123`))
