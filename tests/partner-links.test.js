import test from 'node:test'
import assert from 'node:assert/strict'

import { partnerButtons, partnerEventProps } from '../src/lib/partnerLinks.js'
import { isPartnerLinksEnabledForFlags } from '../src/lib/featureFlags.js'

const link = { kind: 'order', service: 'kuper', url: 'https://example.ru/ref', advertiser: 'ООО Партнёр', erid: 'abc' }

test('shows a button only for a link marked as an ad', () => {
  assert.deepEqual(partnerButtons([link]), [{ ...link, label: 'Заказать' }])
  assert.deepEqual(partnerButtons([
    { ...link, erid: '' },
    { ...link, advertiser: undefined },
    { ...link, url: 'javascript:alert(1)' },
    { ...link, kind: 'other' },
  ]), [])
  assert.deepEqual(partnerButtons(undefined), [])
})

test('events carry the venue, the service and the kind', () => {
  assert.deepEqual(partnerEventProps('papa', link), { slug: 'papa', service: 'kuper', kind: 'order' })
})

test('the flag is off unless the server turns it on', () => {
  assert.equal(isPartnerLinksEnabledForFlags({}), false)
  assert.equal(isPartnerLinksEnabledForFlags({ partner_links: true }), true)
})
