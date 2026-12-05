import test from 'node:test'
import assert from 'node:assert/strict'
import { payDoneToastContent } from '../src/lib/payDoneToast.js'

test('пробный с датой: дата, сумма и отмена автосписания', () => {
  const c = payDoneToastContent({ trial: true, info: { date: '8 декабря', amount: '299 ₽' } })
  assert.equal(c.variant, 'success')
  assert.equal(c.title, 'Пробный период начался')
  assert.match(c.message, /8 декабря спишется 299 ₽/)
  assert.equal(c.cancel, true)
})

test('пробный без суммы и без даты остаётся честным', () => {
  const noAmount = payDoneToastContent({ trial: true, info: { date: '8 декабря', amount: '' } })
  assert.match(noAmount.message, /Первое списание 8 декабря/)
  const noDate = payDoneToastContent({ trial: true, info: null })
  assert.match(noDate.message, /в личном кабинете/)
  assert.equal(noDate.cancel, true)
})

test('обычная оплата не обещает успех: платёж ещё подтверждается', () => {
  const c = payDoneToastContent({ trial: false })
  assert.equal(c.variant, 'info')
  assert.match(c.message, /когда ЮKassa подтвердит/)
  assert.equal(c.cancel, false)
})
