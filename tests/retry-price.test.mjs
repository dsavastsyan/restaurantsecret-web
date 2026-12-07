import assert from 'node:assert/strict'
import test from 'node:test'

import { paymentConditions, retryOffer, withRetryPrice } from '../src/lib/subscribeFlow.js'

const PRICES = { monthly: 299, annual: 1490, trialDays: 3 }

test('идут повторы: на месяце своя цена, год общий', () => {
  const offer = retryOffer({ plan: 'monthly', retry_pay_price_rub: 199 })
  const prices = withRetryPrice(PRICES, offer)
  assert.equal(prices.monthly, 199)
  assert.equal(prices.annual, 1490)
  assert.equal(paymentConditions({ plan: 'monthly', trial: false, prices }).button, 'Оплатить 199 ₽')
})

test('поля нет (старый сервер) или повторов нет: цены не меняются', () => {
  assert.equal(retryOffer({ plan: 'monthly' }), null)
  assert.equal(retryOffer({ plan: 'monthly', retry_pay_price_rub: null }), null)
  assert.equal(retryOffer({ plan: 'mock', retry_pay_price_rub: 199 }), null)
  assert.equal(withRetryPrice(PRICES, null), PRICES)
  assert.equal(withRetryPrice(null, { plan: 'monthly', price: 199 }), null)
})
