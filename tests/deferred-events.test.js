import assert from 'node:assert/strict'
import test from 'node:test'

import { createDeferredTracker } from '../src/services/deferredEvents.js'

function setup(status = 'unset') {
  const target = new EventTarget()
  const sent = []
  const analytics = { status, getConsentStatus() { return this.status }, track: (name, props) => sent.push([name, props]) }
  const track = createDeferredTracker({ analytics, target })
  const answer = (value) => {
    analytics.status = value
    target.dispatchEvent(new Event('rs-consent-update'))
  }
  return { track, answer, sent }
}

test('показ до согласия отправляется после «принять», один раз', () => {
  const { track, answer, sent } = setup()
  track('anyeat_banner_viewed', { segment: 'default' })
  assert.equal(sent.length, 0)
  answer('granted')
  answer('granted')
  assert.deepEqual(sent, [['anyeat_banner_viewed', { segment: 'default' }]])
})

test('после отказа запомненное не отправляется', () => {
  const { track, answer, sent } = setup()
  track('anyeat_modal_viewed', {})
  answer('denied')
  answer('granted')
  assert.equal(sent.length, 0)
})
