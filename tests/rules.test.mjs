// The rules of the line, tested on a small Postgres that runs inside Node. Run: npm test
import { test, beforeEach, afterEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const folder = new URL('../migrations/', import.meta.url)
let db, code, gate

// What the platform gives us online: two kinds of visitors, and the id of the signed-in person.
const platform = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth."user" (id text primary key);
  create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('test.uid', true), '') $$;
  insert into auth."user" values ('bisi'), ('stranger');`

const blank = new PGlite()
await blank.exec(platform)
for (const file of readdirSync(folder).sort()) await blank.exec(readFileSync(new URL(file, folder), 'utf8'))

async function as(role, uid, sql, args = []) {
  await db.query(`select set_config('test.uid', $1, false)`, [uid])
  await db.exec(`set role ${role}`)
  try { return Object.values((await db.query(sql, args)).rows[0] ?? {})[0] } finally { await db.exec('reset role') }
}
const call = (role, uid) => (name, ...args) =>
  as(role, uid, `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')})`, args)
const phone = call('anon', '')
const bisi = call('authenticated', 'bisi')
const stranger = call('authenticated', 'stranger')

const line = () => phone('get_line', code)
const order = async () => (await line()).waiting.filter((w) => w.here).map((w) => w.number)
const last = async () => { const r = (await line()).record[0]; return r && [r.kind, r.number, r.reason] }
// The receptionist presses a button while looking at the newest line.
const next = async () => bisi('next_number', (await line()).inside)
const absent = async () => bisi('not_here', (await line()).inside)
// Takes numbers on new phones until the wanted numbers are given. Returns the phones by number.
async function people(count) {
  const phones = {}
  for (let i = 0; i < count; i++) { const id = randomUUID(); phones[(await phone('take_number', code, id)).number] = id }
  return phones
}
const arrive = (id) => phone('i_am_here', code, id, gate)
const refuses = (promise, message) => assert.rejects(promise, (e) => e.message.includes(message) || assert.fail(e.message))

beforeEach(async () => {
  db = await blank.clone()
  const clinic = await bisi('create_clinic', 'Test clinic', 'Africa/Lagos')
  code = clinic.code; gate = clinic.gateCode
  await bisi('open_line', 30, 8)
})

afterEach(() => db.close())
after(() => blank.close())

test('numbers are given in order, and every third one is kept for the desk', async () => {
  assert.deepEqual(Object.keys(await people(6)).map(Number), [1, 2, 4, 5, 7, 8])
  assert.equal((await bisi('desk_number')).number, 3)
  assert.equal((await bisi('desk_number')).number, 6)
  assert.deepEqual(await last(), ['desk', 6, null])
})

test('one phone gets one number a day', async () => {
  const id = randomUUID()
  assert.equal((await phone('take_number', code, id)).number, 1)
  assert.equal((await phone('take_number', code, id)).number, 1)
  await phone('give_back', code, id)
  assert.equal((await phone('take_number', code, id)).status, 'returned')
  assert.equal((await line()).waiting.length, 0)
})

test('the list closes when all numbers are gone', async () => {
  await people(20)
  assert.equal((await line()).full, true)
  await refuses(phone('take_number', code, randomUUID()), 'no_numbers_left')
})

test('kept numbers can be opened for everybody, and the record says so', async () => {
  await people(20)
  await bisi('open_kept_numbers')
  assert.deepEqual(await last(), ['opened', null, 'opened'])
  assert.equal((await phone('take_number', code, randomUUID())).number, 3)
})

test('the desk still gives numbers when the kept ones are gone', async () => {
  for (let i = 0; i < 10; i++) await bisi('desk_number')
  assert.equal((await bisi('desk_number')).number, 1)
})

test('stopped: no new numbers, for phones or at the desk', async () => {
  await bisi('stop_numbers', true)
  await refuses(phone('take_number', code, randomUUID()), 'no_numbers_left')
  await refuses(bisi('desk_number'), 'no_numbers_left')
  await bisi('stop_numbers', false)
  assert.equal((await phone('take_number', code, randomUUID())).number, 1)
})

test('Next calls the lowest number that is at the clinic', async () => {
  const p = await people(5)
  await arrive(p[5]); await arrive(p[2])
  assert.equal((await next()).inside, 2)
  const after = await next()
  assert.equal(after.inside, 5); assert.equal(after.seen, 1)
  const empty = await next()
  assert.equal(empty.inside, null); assert.equal(empty.seen, 2)
})

test('pressing Next or "did not come" twice skips nobody', async () => {
  const p = await people(5)
  for (const n of [1, 2, 4, 5]) await arrive(p[n])
  await next()
  const [first, second] = [await bisi('next_number', 1), await bisi('next_number', 1)]
  assert.equal(first.inside, 2); assert.equal(second.inside, 2); assert.equal(second.seen, 1)
  await bisi('not_here', 2); await next() // 4 is inside now
  assert.equal((await bisi('not_here', 2)).inside, 4)
  assert.equal((await line()).record.length, 1)
})

test('a new number is never behind the line in the room', async () => {
  const p = await people(5)
  await arrive(p[7]); await next()
  assert.equal((await bisi('desk_number')).number, 9)
})

test('the gate code must be right', async () => {
  const p = await people(1)
  await refuses(phone('i_am_here', code, p[1], 'wrong'), 'wrong_gate_code')
  await refuses(phone('i_am_here', code, randomUUID(), gate), 'no_number_yet')
  assert.deepEqual(await order(), [])
})

test('late: in after the next 3 people, with a record', async () => {
  const p = await people(8) // 1 2 4 5 7 8 10 11
  for (const n of [2, 4, 5, 7, 8]) await arrive(p[n])
  await next() // 2 goes in
  await arrive(p[1])
  assert.deepEqual(await order(), [4, 5, 7, 1, 8])
  assert.deepEqual(await last(), ['back', 1, 'late'])
  await arrive(p[1]) // pressing twice changes nothing
  assert.deepEqual(await order(), [4, 5, 7, 1, 8])
})

test('on time: no move and no record', async () => {
  const p = await people(4)
  await arrive(p[4]); await arrive(p[1])
  assert.deepEqual(await order(), [1, 4]); assert.equal(await last(), undefined)
})

test('called but not there: back 3 places, and closed the second time', async () => {
  const p = await people(6)
  for (const n of [1, 2, 4, 5, 7]) await arrive(p[n])
  await next(); await absent()
  assert.deepEqual(await order(), [2, 4, 5, 1, 7])
  assert.deepEqual(await last(), ['back', 1, 'missed'])
  for (let i = 0; i < 4; i++) await next()
  assert.equal((await line()).inside, 1)
  await absent()
  assert.deepEqual(await last(), ['closed', 1, 'missed'])
  assert.equal((await phone('my_number', code, p[1])).status, 'closed')
})

test('not there, and nobody else is waiting: still on the record', async () => {
  const p = await people(1)
  await arrive(p[1]); await next(); await absent()
  assert.deepEqual(await last(), ['missed', 1, 'missed'])
})

test('urgent care goes to the front, and everybody sees it', async () => {
  const p = await people(6)
  for (const n of [1, 2, 4]) await arrive(p[n])
  await bisi('move_number', 8, 'urgent', 0)
  assert.deepEqual(await order(), [8, 1, 2, 4])
  assert.deepEqual(await last(), ['forward', 8, 'urgent'])
  assert.equal((await next()).inside, 8)
  await arrive(p[5]) // an urgent number that was called doesn't make other people late
  assert.deepEqual(await order(), [1, 2, 4, 5])
})

test('a mistake can be corrected, and everybody sees it', async () => {
  const p = await people(5)
  for (const n of [1, 2, 4, 5]) await arrive(p[n])
  await next(); await next() // pressed twice: 1 is out, 2 is in
  await bisi('move_number', 1, 'mistake', 0)
  assert.deepEqual(await last(), ['reopened', 1, 'mistake'])
  assert.deepEqual(await order(), [1, 4, 5])
  await bisi('move_number', 1, 'mistake', 2)
  assert.deepEqual(await order(), [4, 5, 1])
})

test('moving needs one of the two reasons', async () => {
  await people(2)
  await refuses(bisi('move_number', 2, 'my friend', 0), 'reason_needed')
  await refuses(bisi('move_number', 2, null, 0), 'reason_needed')
  await refuses(bisi('move_number', 2, 'urgent', 5), 'wrong_place')
  await refuses(bisi('move_number', 99, 'urgent', 0), 'no_such_number')
})

test('a stranger cannot press anything in this clinic', async () => {
  const p = await people(2); await arrive(p[1])
  await refuses(stranger('next_number', null), 'no_clinic_yet')
  await stranger('create_clinic', 'Other clinic', 'Africa/Lagos')
  await refuses(stranger('next_number', null), 'no_line_today')
  await stranger('open_line', 10, 5)
  assert.equal((await stranger('next_number', null)).clinic, 'Other clinic')
  assert.equal((await line()).inside, null)
  for (const name of ['next_number', 'not_here']) await refuses(phone(name, null), 'permission denied')
  for (const name of ['desk_number', 'my_clinic', 'open_kept_numbers'])
    await refuses(phone(name), 'permission denied')
})

test('nobody can touch the tables or the inner functions directly', async () => {
  for (const role of ['anon', 'authenticated'])
    for (const table of ['clinics', 'lines', 'tickets', 'records']) {
      await refuses(as(role, 'bisi', `select * from public.${table}`), 'permission denied')
      await refuses(as(role, 'bisi', `delete from public.${table}`), 'permission denied')
    }
  await refuses(as('anon', '', 'select private.today($1)', ['UTC']), 'permission denied')
})

test('even the owner of the database cannot change the line without a record', async () => {
  const p = await people(5)
  for (const n of [1, 2, 4]) await arrive(p[n])
  await refuses(db.query('update tickets set place = 0.1 where number = 4'), 'reason_needed')
  await refuses(db.query(`update tickets set status = 'inside' where number = 4`), 'somebody_else_is_next')
  await refuses(db.query(`update tickets set status = 'done' where number = 1`), 'not_called')
  await refuses(db.query(`insert into tickets (line_id, number, place) select id, 10, 0.1 from lines`), 'own_place')
  await refuses(db.query(`insert into tickets (line_id, number, place) select id, 3, 3 from lines`), 'kept_for_the_desk')
  await refuses(db.query('delete from tickets'), 'cannot_be_changed')
  await db.query(`select set_config('leavelater.reason', 'late', false)`)
  await refuses(db.query('update tickets set place = 0.1 where number = 4'), 'cannot_move_forward')
})

test('nobody can change, delete or invent a record', async () => {
  await people(2); await bisi('move_number', 2, 'urgent', 0)
  await refuses(db.query(`update records set reason = 'mistake'`), 'cannot_be_changed')
  await refuses(db.query('delete from records'), 'cannot_be_changed')
  await refuses(db.query('truncate records'), 'cannot_be_changed')
  await refuses(db.query(`insert into records (line_id, kind) select id, 'forward' from lines`), 'cannot_be_changed')
  await refuses(db.query('delete from lines'), 'too_new_to_delete')
  await refuses(db.query('delete from clinics'), 'too_new_to_delete')
  await db.query(`delete from auth."user" where id = 'bisi'`) // closing the account keeps the record
  assert.equal((await line()).record.length, 1)
})

test('lines older than 30 days are deleted when a new line is opened', async () => {
  await db.query(`insert into clinics (name) values ('Old clinic')`)
  await db.query(`insert into lines (clinic_id, day, size, minutes)
    select id, current_date - d, 10, 5 from clinics, (values (31), (29)) v(d) where name = 'Old clinic'`)
  await db.query(`insert into tickets (line_id, number, place, from_desk, status) select id, 3, 3, true, 'here' from lines
    where day < current_date - 30`)
  await bisi('open_line', 30, 8)
  const { rows } = await db.query(`select current_date - day as age from lines where day < current_date - 1`)
  assert.deepEqual(rows.map((r) => r.age), [29])
  assert.equal((await db.query('select count(*)::int as n from records')).rows[0].n, 0)
})

test('the public page shows numbers only', async () => {
  const p = await people(2); await arrive(p[1])
  const text = JSON.stringify(await line())
  for (const secret of [gate, p[1], p[2], 'phone', 'owner', 'bisi']) assert.ok(!text.includes(secret), secret)
  assert.equal(await phone('get_line', 'nothing'), null)
})

test('a clinic that has not opened today gives no numbers', async () => {
  const other = await stranger('create_clinic', 'Closed clinic', 'Asia/Tokyo')
  assert.equal((await phone('get_line', other.code)).day, null)
  await refuses(phone('take_number', other.code, randomUUID()), 'no_line_today')
  await refuses(phone('take_number', 'nothing', randomUUID()), 'no_such_clinic')
})

test('the speed of the line is measured after 3 visits', async () => {
  const p = await people(5)
  for (const id of Object.values(p)) await arrive(id)
  await next(); await next(); await next()
  assert.equal((await line()).pace, null)
  await next()
  await db.query("update tickets set called_at = done_at - (number || ' minutes')::interval where status = 'done'") // 1, 2 and 4
  assert.equal((await line()).pace, 2)
})

test('a whole busy day keeps the order honest', async () => {
  await db.close(); db = await blank.clone()
  const clinic = await bisi('create_clinic', 'Busy clinic', 'Africa/Lagos'); code = clinic.code; gate = clinic.gateCode
  await bisi('open_line', 90, 5)
  const p = await people(60); const numbers = Object.keys(p).map(Number)
  let seed = 7; const dice = (n) => (seed = (seed * 48271) % 2147483647) % n
  for (let i = 0; i < 260; i++) {
    const what = dice(10)
    if (what < 4) await arrive(p[numbers[dice(numbers.length)]])
    else if (what < 8) { const first = (await order())[0] ?? null; assert.equal((await next()).inside, first) }
    else if (what === 8 && (await line()).inside) await absent()
    else if ((await line()).waiting.length) {
      const w = (await line()).waiting; const n = w[dice(w.length)].number
      await bisi('move_number', n, 'urgent', 0); assert.equal((await order())[0], n)
    }
  }
  const end = await line(); const count = end.record.filter((r) => ['forward', 'back'].includes(r.kind)).length
  assert.equal(end.moved, count); assert.ok(count > 10); assert.ok(end.seen > 20)
})
