import assert from 'node:assert/strict'
import test from 'node:test'

import {
  PDN_CONSENT_STORAGE_KEY,
  PDN_CONSENT_VERSION,
  hasStoredPdnConsent,
  pdnConsentState,
  rememberPdnConsent,
} from '../src/lib/pdnConsent.js'

const visitor = { isLoggedIn: false, stored: false, checked: false }
const consentFields = { pdn_consent: true, pdn_consent_version: 'pdn-consent-2026-11-29' }

test('no contact, no checkbox and no consent fields', () => {
  assert.deepEqual(pdnConsentState({ ...visitor, contact: '   ' }), { ask: false, blocked: false, fields: {} })
})

test('a visitor with a contact must tick the checkbox', () => {
  const unticked = pdnConsentState({ ...visitor, contact: 'name@example.com' })
  assert.deepEqual(unticked, { ask: true, blocked: true, fields: {} })

  const ticked = pdnConsentState({ ...visitor, contact: '+7 900 000-00-00', checked: true })
  assert.deepEqual(ticked, { ask: true, blocked: false, fields: consentFields })
})

test('consent given earlier is not asked again but is still sent', () => {
  const state = pdnConsentState({ ...visitor, contact: 'name@example.com', stored: true })
  assert.deepEqual(state, { ask: false, blocked: false, fields: consentFields })
})

test('a logged-in user is never asked', () => {
  const state = pdnConsentState({ ...visitor, contact: 'name@example.com', isLoggedIn: true })
  assert.deepEqual(state, { ask: false, blocked: false, fields: {} })
})

test('consent is remembered per version and survives a broken storage', () => {
  const values = new Map()
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  assert.equal(hasStoredPdnConsent(storage), false)
  rememberPdnConsent(storage)
  assert.equal(hasStoredPdnConsent(storage), true)
  assert.ok(PDN_CONSENT_STORAGE_KEY.endsWith(PDN_CONSENT_VERSION))

  const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
  assert.doesNotThrow(() => rememberPdnConsent(broken))
  assert.equal(hasStoredPdnConsent(broken), false)
})
