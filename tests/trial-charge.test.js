import test from 'node:test'
import assert from 'node:assert/strict'
import { trialChargeInfo, trialChargeSentence, formatChargeDate } from '../src/lib/trialCharge.js'

test('дата первого списания по-русски', () => {
  assert.equal(formatChargeDate('2026-12-06T12:00:00Z'), '6 декабря')
  assert.equal(formatChargeDate('мусор'), '')
  assert.equal(formatChargeDate(null), '')
})

test('trialChargeInfo: без даты или без пробного ничего не показываем', () => {
  assert.equal(trialChargeInfo({ isTrial: false, chargeAt: '2026-12-06T12:00:00Z' }), null)
  assert.equal(trialChargeInfo({ chargeAt: null }), null)
})

test('trialChargeInfo и фраза: с суммой и без', () => {
  const withAmount = trialChargeInfo({ chargeAt: '2026-12-06T12:00:00Z', amountRub: 299 })
  assert.equal(withAmount.date, '6 декабря')
  assert.match(withAmount.amount, /299/)
  assert.match(trialChargeSentence(withAmount), /Первое списание — 6 декабря, сумма — .*299/)
  const noAmount = trialChargeInfo({ chargeAt: '2026-12-06T12:00:00Z' })
  assert.equal(noAmount.amount, '')
  assert.equal(trialChargeSentence(noAmount), 'Первое списание — 6 декабря.')
})
