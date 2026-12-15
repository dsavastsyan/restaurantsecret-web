import test from 'node:test'
import assert from 'node:assert/strict'
import { payDoneToastContent } from '../src/lib/payDoneToast.js'

test('неподтверждённая оплата не обещает успех', () => {
  const c = payDoneToastContent()
  assert.equal(c.variant, 'info')
  assert.match(c.message, /когда ЮKassa подтвердит/)
})
