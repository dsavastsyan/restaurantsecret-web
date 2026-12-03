import assert from 'node:assert/strict'
import test from 'node:test'

import {
  PRICE_DEADLINE_ISO,
  PRICE_DEADLINE_MS,
  computeCountdown,
  pluralRu,
  resolveDeadlineMs,
  timerParts,
} from '../src/lib/priceDeadline.js'

const DEADLINE = Date.parse('2026-12-07T20:59:59Z')

test('конец отсчёта: 23:59:59 7 декабря по Москве', () => {
  assert.equal(PRICE_DEADLINE_ISO, '2026-12-07T20:59:59Z')
  assert.equal(new Date(PRICE_DEADLINE_MS).toLocaleString('sv-SE', { timeZone: 'Europe/Moscow' }), '2026-12-07 23:59:59')
})

test('больше суток: дни, часы, минуты', () => {
  const now = DEADLINE - (3 * 24 * 60 + 14 * 60 + 22) * 60 * 1000
  assert.deepEqual(computeCountdown(now, DEADLINE), { phase: 'more', days: 3, hours: 14, minutes: 22 })
  assert.deepEqual(timerParts(computeCountdown(now, DEADLINE)).map((p) => `${p.value} ${p.label}`), ['3 дня', '14 часов', '22 минуты'])
})

test('меньше суток: последний день, только часы и минуты', () => {
  const now = DEADLINE - (5 * 60 + 12) * 60 * 1000
  const state = computeCountdown(now, DEADLINE)
  assert.equal(state.phase, 'last')
  assert.deepEqual(timerParts(state).map((p) => `${p.value} ${p.label}`), ['5 часов', '12 минут'])
})

test('ровно сутки ещё не последний день, на секунду меньше уже последний', () => {
  assert.equal(computeCountdown(DEADLINE - 24 * 60 * 60 * 1000, DEADLINE).phase, 'more')
  assert.equal(computeCountdown(DEADLINE - 24 * 60 * 60 * 1000 + 1000, DEADLINE).phase, 'last')
})

test('после конца отсчёта: ended', () => {
  assert.equal(computeCountdown(DEADLINE, DEADLINE).phase, 'ended')
  assert.equal(computeCountdown(DEADLINE + 1, DEADLINE).phase, 'ended')
})

test('склонения', () => {
  assert.equal(pluralRu(1, 'день', 'дня', 'дней'), 'день')
  assert.equal(pluralRu(2, 'день', 'дня', 'дней'), 'дня')
  assert.equal(pluralRu(11, 'час', 'часа', 'часов'), 'часов')
  assert.equal(pluralRu(21, 'минута', 'минуты', 'минут'), 'минута')
})

test('подмена даты работает только вне боевых адресов', () => {
  const search = '?price_deadline=2026-12-05T10:00:00Z'
  assert.deepEqual(resolveDeadlineMs({ search, hostname: 'restaurantsecret.ru' }), { deadlineMs: PRICE_DEADLINE_MS, preview: false })
  assert.deepEqual(resolveDeadlineMs({ search, hostname: 'www.restaurantsecret.ru' }), { deadlineMs: PRICE_DEADLINE_MS, preview: false })
  assert.deepEqual(resolveDeadlineMs({ search, hostname: 'develop.restaurantsecret-web.pages.dev' }), {
    deadlineMs: Date.parse('2026-12-05T10:00:00Z'),
    preview: true,
  })
})

test('подмена даты запоминается на сессию и мусор игнорируется', () => {
  const data = new Map()
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  const host = 'localhost'
  resolveDeadlineMs({ search: '?price_deadline=2026-12-07T20:00:00Z', hostname: host, storage })
  assert.equal(resolveDeadlineMs({ search: '', hostname: host, storage }).deadlineMs, Date.parse('2026-12-07T20:00:00Z'))
  assert.deepEqual(resolveDeadlineMs({ search: '?price_deadline=abc', hostname: host, storage: null }), { deadlineMs: PRICE_DEADLINE_MS, preview: false })
})
