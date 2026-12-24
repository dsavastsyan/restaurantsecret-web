import assert from 'node:assert/strict'
import test from 'node:test'

import { isTransientError, retryTransient } from '../src/lib/retryTransient.js'

const noWait = { sleep: async () => {}, random: () => 0 }

function failing(errors) {
  let calls = 0
  return {
    run: async () => {
      const error = errors[calls]
      calls += 1
      if (error) throw error
      return 'ok'
    },
    calls: () => calls,
  }
}

test('repeats a server error and returns the next answer', async () => {
  const request = failing([{ status: 500 }, { kind: 'network', status: null }])
  const waits = []
  const result = await retryTransient(request.run, { random: () => 0, sleep: async (ms) => waits.push(ms) })
  assert.equal(result, 'ok')
  assert.equal(request.calls(), 3)
  assert.deepEqual(waits, [1500, 5000])
})

test('gives up after two repeats', async () => {
  const request = failing([{ status: 502 }, { status: 502 }, { status: 503 }])
  await assert.rejects(retryTransient(request.run, noWait), { status: 503 })
  assert.equal(request.calls(), 3)
})

test('does not repeat client errors, timeouts or aborts', async () => {
  for (const error of [{ status: 404 }, { status: 429 }, { kind: 'timeout', status: null }, { name: 'AbortError' }]) {
    const request = failing([error])
    await assert.rejects(retryTransient(request.run, noWait))
    assert.equal(request.calls(), 1)
  }
})

test('treats a dropped connection as transient', () => {
  assert.equal(isTransientError(new TypeError('Failed to fetch')), true)
  assert.equal(isTransientError(null), false)
})
