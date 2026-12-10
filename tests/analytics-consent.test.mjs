import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const stubs = {
  '@/config/api': 'export const ANALYTICS_ENABLED = true; export const PD_API_BASE = "https://pd.test"',
  '@/lib/api': 'export const tryRefresh = async () => null',
}
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/services/analytics.js', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env.DEV': 'false' },
  plugins: [{
    name: 'stubs',
    setup(b) {
      b.onResolve({ filter: /^@\// }, (args) => ({ path: args.path, namespace: 'stub' }))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: stubs[args.path] }))
    },
  }],
})
const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`

function memoryStorage() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  }
}

let loads = 0
async function visit() {
  const requests = []
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  define('localStorage', memoryStorage())
  define('sessionStorage', memoryStorage())
  define('navigator', { userAgent: 'Mozilla/5.0' })
  define('document', { referrer: 'https://ya.ru/', title: '' })
  define('window', {
    location: { pathname: '/restaurants/x/menu/', search: '?utm_source=ads', hash: '', href: '' },
    screen: { width: 390, height: 844 },
    innerWidth: 390,
    innerHeight: 800,
    devicePixelRatio: 3,
    dispatchEvent: () => true,
  })
  define('fetch', async (url, init) => {
    requests.push({ path: new URL(url).pathname, body: JSON.parse(init.body), headers: init.headers })
    return { ok: true, status: 204 }
  })
  localStorage.setItem('rs_access', 'a.b.c')
  // a fresh module per visit: the service reads the location when it is created
  const { analytics } = await import(`${moduleUrl}#${loads += 1}`)
  const events = () => requests.filter((r) => r.path === '/api/analytics/event')
  return { analytics, requests, events }
}

test('a visit without consent is sent with no identifiers or attribution', async () => {
  const { analytics, events } = await visit()
  await analytics.trackSessionStart()
  await analytics.trackSessionStart()

  assert.equal(events().length, 1)
  assert.deepEqual(events()[0].body, { event_name: 'session_start', props: {} })
  assert.equal(events()[0].headers.Authorization, undefined)
  assert.equal(localStorage.getItem('rs_anon_id'), null)
})

test('accepting later sends the full visit marked as already counted', async () => {
  const { analytics, events } = await visit()
  await analytics.trackSessionStart()
  await analytics.setConsent('granted')
  await new Promise((resolve) => setImmediate(resolve))

  const full = events().find((r) => r.body.props.landing_path && r.body.event_name === 'session_start')
  assert.equal(full.body.props.counted_anonymously, true)
  assert.equal(full.body.props.utm_source, 'ads')
  assert.equal(full.body.anon_id, localStorage.getItem('rs_anon_id'))
  assert.ok(full.body.session_id)
})

test('a refusal is recorded even for a visitor with no id yet', async () => {
  const { analytics, requests, events } = await visit()
  await analytics.setConsent('denied')

  const consent = requests.find((r) => r.path === '/api/consent/analytics')
  assert.equal(consent.body.status, 'denied')
  assert.ok(consent.body.anon_id)
  assert.equal(events().length, 0)
})

test('other events are not sent without consent', async () => {
  const { analytics, requests } = await visit()
  assert.equal(await analytics.track('subscription_canceled', { plan: 'monthly' }), false)
  assert.equal(requests.length, 0)
})
