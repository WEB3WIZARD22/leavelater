// How the app behaves when the database is busy. Run: npm test
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { call } from '../src/call.ts'

const real = globalThis.fetch
afterEach(() => { globalThis.fetch = real })
const backend = { url: 'http://test', key: 'k' }
function answers(...list) {
  const asked = []
  globalThis.fetch = async (url, options) => {
    asked.push({ url, options })
    const [status, body] = list[Math.min(asked.length, list.length) - 1]
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }
  return asked
}

test('busy: it asks again until it gets the number', async () => {
  const asked = answers([429, { message: 'busy' }], [200, { number: 4 }])
  assert.deepEqual(await call(backend, 'take_number', { phone: 'x' }), { number: 4 })
  assert.equal(asked.length, 2)
  assert.equal(asked[0].url, 'http://test/rest/rpc/take_number')
})

test('busy for too long: it stops and says so', async () => {
  answers([429, { message: 'x' }])
  await assert.rejects(call(backend, 'take_number', {}, undefined, 50), { message: 'busy' })
})

test('a refusal is not asked again', async () => {
  const asked = answers([400, { message: 'no_numbers_left' }])
  await assert.rejects(call(backend, 'take_number'), { message: 'no_numbers_left', status: 400 })
  assert.equal(asked.length, 1)
})

test('no internet: it does not press twice', async () => {
  let asked = 0
  globalThis.fetch = async () => { asked++; throw new TypeError('no internet') }
  await assert.rejects(call(backend, 'next_number'), TypeError)
  assert.equal(asked, 1)
})
