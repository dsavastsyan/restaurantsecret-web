import test from 'node:test'
import assert from 'node:assert/strict'
import { cabinetCard } from '../src/lib/cabinetCard.js'

const now = new Date('2026-12-25T12:00:00Z')
const future = '2027-01-25T12:00:00Z'

test('никогда не подписывался: приглашение на пробный период', () => {
  const card = cabinetCard({ status: 'none' }, { trialLabel: '3 дня', now })
  assert.equal(card.tone, 'off')
  assert.equal(card.title, 'Попробуйте 3 дня бесплатно')
})

test('активная с автопродлением: дата и сумма списания', () => {
  const card = cabinetCard(
    { status: 'active', expires_at: future, next_charge_at: future, auto_renewal_enabled: true, price_rub: 299 },
    { now },
  )
  assert.equal(card.tone, 'active')
  assert.match(card.note, /^Следующее списание 25\.01\.2027, 299 ₽$/)
})

test('отменена, но оплаченный срок не вышел: доступ до даты', () => {
  const card = cabinetCard({ status: 'canceled', expires_at: future, canceled_at: '2026-12-20' }, { now })
  assert.equal(card.tone, 'active')
  assert.equal(card.note, 'Доступ до 25.01.2027')
})

test('срок вышел: не активна', () => {
  const card = cabinetCard({ status: 'active', expires_at: '2026-12-01' }, { now })
  assert.equal(card.tone, 'off')
})

test('идут повторы списания: предупреждение', () => {
  const card = cabinetCard(
    { status: 'expired', payment_retry_scheduled: true, can_cancel: true, expires_at: '2026-12-01' },
    { now },
  )
  assert.equal(card.title, 'Оплата не прошла')
})
