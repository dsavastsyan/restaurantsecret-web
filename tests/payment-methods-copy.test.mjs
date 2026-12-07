import assert from 'node:assert/strict'
import test from 'node:test'

import { addCardHint, cardRemovedNotice, deleteCardDialog } from '../src/lib/paymentMethodsCopy.js'

const later = new Date(Date.now() + 3 * 86_400_000).toISOString()

test('removing the subscription card warns that autopay turns off', () => {
  const dialog = deleteCardDialog({ used_for_autopay: true }, { state: 'on', access_until: later })
  assert.equal(dialog.title, 'Удалить карту и отключить автопродление?')
  assert.match(dialog.text, /доступ сохранится до \d{2}\.\d{2}\.\d{4}/)
  assert.equal(dialog.confirm, 'Удалить и отключить')
  assert.match(deleteCardDialog({ used_for_autopay: true }, { state: 'on', access_until: null }).text, /новых списаний не будет/)
})

test('removing another card says the subscription does not change', () => {
  assert.match(deleteCardDialog({ used_for_autopay: false }, { state: 'on' }).text, /без изменений/)
})

test('an older server without the new fields keeps the previous texts', () => {
  assert.equal(deleteCardDialog({}, null).confirm, 'Да, удалить')
  assert.equal(addCardHint(null), null)
  assert.equal(cardRemovedNotice({ ok: true }), null)
})

test('hint and notice follow the subscription state', () => {
  assert.match(addCardHint({ state: 'on' }), /оплачиваться с неё/)
  assert.match(addCardHint({ state: 'off_with_access' }), /снова включится/)
  assert.match(cardRemovedNotice({ autopay_canceled: true, access_until: later }), /доступ сохранится до/)
  assert.equal(cardRemovedNotice({ autopay_canceled: true, access_until: '2020-01-01T00:00:00Z' }), 'Карта удалена. Автопродление отключено')
})
