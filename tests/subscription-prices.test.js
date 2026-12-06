import assert from 'node:assert/strict'
import test from 'node:test'

import {
  annualSavingRub,
  fetchSubscriptionPrices,
  formatPerDay,
  formatRub,
  monthlyLabel,
  normalizePrices,
  resetSubscriptionPricesCache,
  trialDaysLabel,
  trialFreeLabel
} from '../src/lib/subscriptionPrices.js'

const ok = (body) => async () => ({ ok: true, json: async () => body })

test('normalizePrices принимает ответ ручки', () => {
  assert.deepEqual(normalizePrices({ ok: true, monthly: 299, annual: 1490 }), { monthly: 299, annual: 1490, trialDays: null })
  assert.deepEqual(normalizePrices({ ok: true, monthly: 199, annual: 1490, trial_days: 7 }), { monthly: 199, annual: 1490, trialDays: 7 })
})

test('длина пробного берётся с сервера и склоняется', () => {
  assert.equal(normalizePrices({ monthly: 299, trial_days: 3 }).trialDays, 3)
  assert.equal(normalizePrices({ monthly: 299, trial_days: 0 }).trialDays, null)
  assert.equal(normalizePrices({ monthly: 299, trial_days: 'x' }).trialDays, null)
  assert.equal(trialDaysLabel({ trialDays: 3 }), '3 дня')
  assert.equal(trialDaysLabel({ trialDays: 7 }), '7 дней')
  assert.equal(trialDaysLabel({ trialDays: 1 }), '1 день')
  assert.equal(trialDaysLabel({ trialDays: 21 }), '21 день')
  assert.equal(trialDaysLabel(null, 'x'), 'x')
  assert.equal(trialFreeLabel({ trialDays: 3 }), '3 дня бесплатно')
  assert.equal(trialFreeLabel(null), 'Пробный период бесплатно')
})

test('normalizePrices без месячной цены даёт null, без годовой берёт запасную', () => {
  assert.equal(normalizePrices(null), null)
  assert.equal(normalizePrices({ ok: true }), null)
  assert.equal(normalizePrices({ ok: true, monthly: 'abc' }), null)
  assert.equal(normalizePrices({ ok: true, monthly: 0 }), null)
  assert.equal(normalizePrices({ ok: false, monthly: 299 }), null)
  assert.deepEqual(normalizePrices({ monthly: 299 }), { monthly: 299, annual: 1490, trialDays: null })
})

test('подписи строятся из цены', () => {
  const prices = { monthly: 299, annual: 1490 }
  assert.equal(monthlyLabel(prices), '299\u00a0₽/мес')
  assert.equal(monthlyLabel(null, 'Цена при оформлении'), 'Цена при оформлении')
  assert.equal(annualSavingRub(prices), 2098)
  assert.equal(annualSavingRub({ monthly: 199, annual: 1490 }), 898)
  assert.equal(annualSavingRub(null), null)
  assert.equal(formatPerDay({ monthly: 199, annual: 1490 }), '6,6 ₽')
  assert.equal(formatPerDay({ monthly: 299, annual: 1490 }), '10 ₽')
  assert.equal(formatPerDay(null), '')
  assert.equal(formatRub(1490).replace(/\s/g, ' '), '1 490 ₽')
})

test('fetchSubscriptionPrices берёт цены, кэширует и не падает при сбое', async () => {
  resetSubscriptionPricesCache()
  let calls = 0
  const impl = async (url) => {
    calls += 1
    assert.match(url, /\/api\/subscriptions\/prices$/)
    return { ok: true, json: async () => ({ ok: true, monthly: 299, annual: 1490 }) }
  }
  assert.deepEqual(await fetchSubscriptionPrices('https://pd.test', impl), { monthly: 299, annual: 1490, trialDays: null })
  assert.deepEqual(await fetchSubscriptionPrices('https://pd.test', impl), { monthly: 299, annual: 1490, trialDays: null })
  assert.equal(calls, 1)

  resetSubscriptionPricesCache()
  assert.equal(await fetchSubscriptionPrices('', async () => ({ ok: false, status: 503 })), null)
  resetSubscriptionPricesCache()
  assert.equal(await fetchSubscriptionPrices('', async () => { throw new Error('offline') }), null)
  resetSubscriptionPricesCache()
  assert.equal(await fetchSubscriptionPrices('', ok({ ok: true, monthly: null })), null)
  resetSubscriptionPricesCache()
})
