import assert from 'node:assert/strict'
import test from 'node:test'

import { addCardHint, cardRemovedNotice, deleteCardDialog, replacedCardId } from '../src/lib/paymentMethodsCopy.js'

const later = new Date(Date.now() + 3 * 86_400_000).toISOString()

test('removing the subscription card warns that autopay turns off', () => {
  const dialog = deleteCardDialog({ used_for_autopay: true }, { state: 'on', access_until: later })
  assert.equal(dialog.title, 'Удалить карту и отключить автопродление?')
  assert.match(dialog.text, /доступ сохранится до \d{2}\.\d{2}\.\d{4}/)
  assert.equal(dialog.confirm, 'Удалить')
  assert.equal(dialog.replace, 'Заменить карту')
  assert.match(deleteCardDialog({ used_for_autopay: true }, { state: 'on', access_until: null }).text, /новых списаний не будет/)
})

test('removing another card says the subscription does not change', () => {
  assert.match(deleteCardDialog({ used_for_autopay: false }, { state: 'on' }).text, /без изменений/)
  assert.equal(deleteCardDialog({ used_for_autopay: false }, { state: 'on' }).replace, null)
})

test('an older server without the new fields keeps the previous texts', () => {
  assert.equal(deleteCardDialog({}, null).confirm, 'Удалить')
  assert.equal(addCardHint(null), null)
  assert.equal(cardRemovedNotice({ ok: true }), null)
})

test('hint and notice follow the subscription state', () => {
  assert.match(addCardHint({ state: 'on' }), /оплачиваться с неё/)
  assert.match(addCardHint({ state: 'off_with_access' }), /снова включится/)
  assert.match(cardRemovedNotice({ autopay_canceled: true, access_until: later }), /доступ сохранится до/)
  assert.equal(cardRemovedNotice({ autopay_canceled: true, access_until: '2020-01-01T00:00:00Z' }), 'Карта удалена. Автопродление отключено')
})

test('the replaced card is removed only after the subscription moved to another one', () => {
  const old = { id: 1, used_for_autopay: false }
  assert.equal(replacedCardId([old, { id: 2, used_for_autopay: true }], 1), 1)
  // привязка не удалась: подписка всё ещё на старой карте
  assert.equal(replacedCardId([{ id: 1, used_for_autopay: true }], 1), null)
  // подписки на другой карте нет: старую не трогаем
  assert.equal(replacedCardId([old, { id: 2, used_for_autopay: false }], 1), null)
  assert.equal(replacedCardId([old], null), null)
})

// Сервер отдаёт bigint строкой, а sessionStorage возвращает строку.
test('the replaced card is found when the server sends string ids', () => {
  const methods = [{ id: '930', used_for_autopay: false }, { id: '932', used_for_autopay: true }]
  assert.equal(replacedCardId(methods, '930'), '930')
  assert.equal(replacedCardId(methods, 930), '930')
  assert.equal(replacedCardId([{ id: '930', used_for_autopay: true }], '930'), null)
})
