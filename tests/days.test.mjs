// The secret code, the break and the new day, tested on a small Postgres that runs inside Node. Run: npm test
import { test, beforeEach, afterEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const folder = new URL('../migrations/', import.meta.url)
const blank = new PGlite()
await blank.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth."user" (id text primary key);
  create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('test.uid', true), '') $$;
  insert into auth."user" values ('bisi'), ('stranger');`)
for (const file of readdirSync(folder).sort()) await blank.exec(readFileSync(new URL(file, folder), 'utf8'))

// A time zone where it is about noon now, so that "later today" always exists.
const hour = new Date().getUTCHours()
const zone = hour === 12 ? 'UTC' : hour < 12 ? `Etc/GMT-${12 - hour}` : `Etc/GMT+${hour - 12}`

let db, code, gate
const call = (role, uid) => async (name, args = {}) => {
  await db.query(`select set_config('test.uid', $1, false)`, [uid])
  await db.exec(`set role ${role}`)
  const keys = Object.keys(args)
  try {
    return (await db.query(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as a`, Object.values(args))).rows[0].a
  } finally { await db.exec('reset role') }
}
const phone = call('anon', ''), bisi = call('authenticated', 'bisi'), stranger = call('authenticated', 'stranger')
const refuses = (promise, message) => assert.rejects(promise, (e) => e.message.includes(message) || assert.fail(e.message))
const line = () => phone('get_line', { clinic_code: code })
const take = (id) => phone('take_number', { clinic_code: code, phone: id })
const mine = (id) => phone('my_number', { clinic_code: code, phone: id })
const later = (id) => phone('my_next_day', { clinic_code: code, phone: id })
const arrive = (id) => phone('i_am_here', { clinic_code: code, phone: id, gate })
const plus = (day, days) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)
const move = async (days, starts = '08:00') => bisi('move_day', { to_day: plus((await line()).day, days), starts })

/** The next morning: every day of this clinic moves into the past. Only a test can do this, with the locks taken off. */
async function sleep(nights) {
  await db.exec('alter table lines disable trigger guard_update')
  await db.query('update lines set day = day - $1::int where day <= current_date + 1', [nights + 100])
  await db.query('update lines set day = day - $1::int where day > current_date - 60', [nights])
  await db.query('update lines set day = day + 100 where day < current_date - 60')
  await db.exec('alter table lines enable trigger guard_update')
}

beforeEach(async () => {
  db = await blank.clone()
  const clinic = await bisi('create_clinic', { name: 'Test clinic', timezone: zone })
  code = clinic.code; gate = clinic.gateCode
  await bisi('open_line', { size: 30, minutes: 8 })
})
afterEach(() => db.close())
after(() => blank.close())

test('the secret code: the phone and the desk see the same one', async () => {
  const id = randomUUID()
  const ticket = await take(id)
  assert.ok(ticket.check >= 1000 && ticket.check <= 9999)
  assert.equal((await mine(id)).check, ticket.check)
  assert.equal((await bisi('desk_checks'))[ticket.number], ticket.check)
  const paper = await bisi('desk_number')
  assert.equal((await bisi('desk_checks'))[paper.number], paper.check)
})

test('the secret code: nobody else can get it', async () => {
  const id = randomUUID()
  const { check } = await take(id)
  await take(randomUUID())
  assert.ok(!JSON.stringify((await line()).waiting).includes(String(check)))
  assert.ok(!('check' in (await line())))
  assert.equal(await mine(randomUUID()), null)
  await refuses(phone('desk_checks'), 'permission denied')
  await refuses(stranger('desk_checks'), 'no_clinic_yet')
  await refuses(db.query('update tickets set proof = 1234'), 'cannot_change_owner')
})

test('the secret codes are not all the same, and not in order', async () => {
  const codes = []
  for (let i = 0; i < 12; i++) codes.push((await take(randomUUID())).check)
  assert.ok(new Set(codes).size > 9)
  assert.notDeepEqual(codes, [...codes].sort((a, b) => a - b))
})

test('a break: everybody sees until when, and the next person ends it', async () => {
  const id = randomUUID()
  await take(id); await arrive(id)
  const paused = await bisi('pause_line', { until: '23:30' })
  assert.ok(Date.parse(paused.pausedUntil) > Date.parse(paused.now))
  assert.equal(paused.record[0].kind, 'paused')
  const on = await bisi('next_number', { after: null })
  assert.equal(on.inside, 1)
  assert.equal(on.pausedUntil, null)
  assert.equal(on.record[0].kind, 'resumed')
  await refuses(bisi('pause_line', { until: '00:01' }), 'time_is_over')
  await refuses(phone('pause_line', { until: '23:30' }), 'permission denied')
})

test('another day: the same order, the same secret code, and everybody sees it', async () => {
  const phones = [randomUUID(), randomUUID(), randomUUID()] // numbers 1, 2 and 4
  const codes = []
  for (const id of phones) codes.push((await take(id)).check)
  await arrive(phones[0]); await arrive(phones[2])
  await bisi('move_number', { number: 4, reason: 'urgent' }) // 4 is now before 1 and 2
  const moved = await move(2)
  assert.deepEqual(moved.shifted, [1, 2, 4])
  assert.equal(moved.waiting.length, 0)
  assert.equal(moved.movedTo, plus(moved.day, 2))
  assert.deepEqual([moved.record[0].kind, moved.record[0].people], ['moved_day', 3])
  assert.equal((await mine(phones[0])).status, 'moved')
  const days = await Promise.all(phones.map(later))
  assert.deepEqual(days.map((d) => [d.number, d.was]), [[2, 1], [3, 2], [1, 4]])
  assert.deepEqual(days.map((d) => d.check), codes)
  assert.equal(await later(randomUUID()), null)
  await refuses(take(randomUUID()), 'no_numbers_left')
})

test('another day: the person inside and people who were seen stay', async () => {
  const phones = [randomUUID(), randomUUID(), randomUUID()]
  for (const id of phones) { await take(id); await arrive(id) }
  await bisi('next_number', { after: null }); await bisi('next_number', { after: 1 })
  const moved = await move(1)
  assert.equal(moved.inside, 2)
  assert.deepEqual(moved.shifted, [4])
  assert.equal(await later(phones[0]), null)
  assert.equal((await bisi('next_number', { after: 2 })).seen, 2)
})

test('the new day: they come first, and new people get the numbers after them', async () => {
  const phones = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  for (const id of phones) await take(id)
  const paper = await bisi('desk_number')
  await move(1)
  await sleep(1)
  const early = await line()
  assert.equal(early.planned, true)
  assert.equal(early.waiting.length, 5)
  assert.equal((await mine(phones[3])).number, 5)
  await arrive(phones[0]) // somebody is at the gate before the clinic opens
  await refuses(take(randomUUID()), 'no_numbers_left')
  const open = await bisi('open_line', { size: 3, minutes: 10 }) // too small by mistake: the 5 people still have a place
  assert.deepEqual([open.planned, open.size, open.minutes, open.stopped], [false, 5, 10, false])
  assert.equal(open.record.at(-1).kind, 'carried')
  assert.deepEqual(open.waiting.find((w) => w.was === paper.number), { number: 3, here: false, was: 3 })
  assert.equal((await bisi('next_number', { after: null })).inside, 1)
  assert.equal((await take(phones[0])).number, 1, 'the same phone does not get a second number')
})

test('the new day: new numbers go on after the people from before', async () => {
  for (let i = 0; i < 3; i++) await take(randomUUID())
  await move(1)
  await sleep(1)
  await bisi('open_line', { size: 30, minutes: 8 })
  assert.equal((await take(randomUUID())).number, 4)
  assert.equal((await bisi('desk_number')).number, 6)
})

test('another day can be corrected, and moved a second time', async () => {
  const id = randomUUID()
  await take(id)
  const today = (await line()).day
  await move(1)
  await move(3, '09:30')
  assert.equal((await later(id)).day, plus(today, 3))
  assert.equal((await line()).movedTo, plus(today, 3))
  assert.equal((await db.query('select count(*)::int n from lines')).rows[0].n, 2)
  await sleep(3)
  await move(1)
  const again = await later(id)
  assert.equal(again.was, 1)
  assert.equal(again.day, plus((await line()).day, 1))
})

test('"I can’t come on that day": the place is free for the next person', async () => {
  const phones = [randomUUID(), randomUUID()]
  for (const id of phones) await take(id)
  await move(1)
  assert.equal(await phone('give_back_next_day', { clinic_code: code, phone: phones[0] }), null)
  assert.equal((await later(phones[1])).number, 2)
  await sleep(1)
  assert.deepEqual((await line()).waiting.map((w) => w.number), [2])
})

test('the list of clinics: open ones first, and a clinic can hide itself', async () => {
  const list = () => phone('list_clinics')
  const other = await stranger('create_clinic', { name: 'A closed clinic', timezone: zone })
  await take(randomUUID())
  assert.deepEqual(await list(), [
    { name: 'Test clinic', code, state: 'open', waiting: 1 }, { name: 'A closed clinic', code: other.code, state: 'closed', waiting: 0 }])
  await bisi('stop_numbers', { stop: true })
  assert.equal((await list())[0].state, 'full')
  assert.ok(!JSON.stringify(await list()).includes(gate))
  assert.equal((await stranger('show_in_list', { show: false })).listed, false)
  assert.deepEqual((await list()).map((c) => c.name), ['Test clinic'])
  assert.equal((await phone('get_line', { clinic_code: other.code })).clinic, 'A closed clinic', 'its link still works')
  await refuses(phone('show_in_list', { show: false }), 'permission denied')
  // Nobody used it for a long time.
  await stranger('show_in_list', { show: true })
  await db.query(`update clinics set created_at = now() - interval '31 days'`)
  assert.deepEqual((await list()).map((c) => c.name), ['Test clinic'])
})

test('another day: wrong days and strangers are refused', async () => {
  await refuses(move(1), 'nobody_is_waiting')
  const id = randomUUID()
  await take(id)
  await refuses(move(0), 'wrong_day')
  await refuses(move(-1), 'wrong_day')
  await refuses(move(61), 'wrong_day')
  const to_day = plus((await line()).day, 1)
  await refuses(phone('move_day', { to_day, starts: '08:00' }), 'permission denied')
  await refuses(stranger('move_day', { to_day, starts: '08:00' }), 'no_clinic_yet')
  await refuses(phone('my_next_day', { clinic_code: 'nothing', phone: id }).then((a) => { if (a === null) throw new Error('empty') }), 'empty')
})

test('even the owner of the database cannot move people to another day in secret', async () => {
  await take(randomUUID())
  await refuses(db.query(`update tickets set status = 'moved'`), 'reason_needed')
  await move(1)
  await refuses(db.query(`update tickets set status = 'home' where status = 'moved'`), 'another_day')
  await refuses(db.query(`insert into tickets (line_id, number, place, carried) select id, 9, 9, true from lines where not opened`), 'only_a_planned_day')
})
