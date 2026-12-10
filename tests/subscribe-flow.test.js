import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildConsentBody,
  buildSubscribeLink,
  firstChargeDate,
  isFlowPath,
  normalizeAppPath,
  paymentConditions,
  resolvePayMode,
  storeSubscriptionSource,
  trialReturnOutcome,
  STORE_SUBSCRIPTIONS,
  COMMUNICATION_CONSENT_VERSION
} from '../src/lib/subscribeFlow.js'

const NOW = new Date('2026-12-10T10:00:00Z')

test('ссылка на окно запоминает страницу, с которой нажали', () => {
  const link = buildSubscribeLink('/restaurants/burger/menu?x=1')
  assert.equal(link.to, '/subscribe')
  assert.equal(link.state.returnTo, '/restaurants/burger/menu?x=1')
  assert.equal(link.state.backgroundLocation.pathname, '/restaurants/burger/menu')
  assert.equal(link.state.backgroundLocation.search, '?x=1')
})

test('ссылка на окно без страницы или с чужим адресом открывает страницу подписки', () => {
  assert.equal(buildSubscribeLink(undefined).state, undefined)
  assert.equal(buildSubscribeLink('//evil.example').state, undefined)
  assert.equal(buildSubscribeLink('/login').state, undefined)
  assert.equal(buildSubscribeLink('/account/subscription').state, undefined)
})

test('адрес возврата из ссылки не может увести на чужой сайт', () => {
  const origin = 'https://restaurantsecret.ru'
  for (const value of ['//evil.example', '/\\evil.example', '\\\\evil.example', '/\t/evil.example', '/\n\\evil.example', 'https://evil.example']) {
    assert.equal(normalizeAppPath(value), null, JSON.stringify(value))
  }
  const own = '/restaurants/burger/menu?q=%5C&x=1#top'
  assert.equal(normalizeAppPath(own), own)
  assert.equal(new URL(own, origin).origin, origin)
  // Так браузер прочитал бы отклонённый адрес.
  assert.equal(new URL('/\\evil.example', origin).host, 'evil.example')
})

test('служебные страницы не считаются местом возврата', () => {
  assert.equal(isFlowPath('/login'), true)
  assert.equal(isFlowPath('/subscribe?x=1'), true)
  assert.equal(isFlowPath('/restaurants/a/menu'), false)
})

test('согласия: реклама одной галочкой, версия текста передаётся', () => {
  assert.deepEqual(buildConsentBody(true), {
    personal_data_advertising: true,
    marketing_communications: true,
    consent_version: COMMUNICATION_CONSENT_VERSION,
    pdn_consent: true,
    pdn_consent_version: COMMUNICATION_CONSENT_VERSION
  })
  assert.equal(buildConsentBody(false).marketing_communications, false)
  assert.equal(buildConsentBody(undefined).personal_data_advertising, false)
})

test('дата первого списания считается от длины пробного с сервера', () => {
  const date = firstChargeDate(3, NOW)
  assert.equal(date.toISOString(), '2026-12-13T10:00:00.000Z')
  assert.equal(firstChargeDate(null, NOW), null)
  assert.equal(firstChargeDate(0, NOW), null)
})

test('условия пробного: проверка 1 ₽, периодичность и где отменить, без даты', () => {
  const prices = { monthly: 299, annual: 1490, trialDays: 3 }
  const c = paymentConditions({ plan: 'annual', trial: true, prices })
  assert.equal(
    c.text,
    'Проверка способа оплаты: спишем 1 ₽ и сразу вернём. Автоплатёж раз в год. Отмена в любой момент в личном кабинете.'
  )
  assert.equal(c.button, 'Оформить пробный период')
  const monthly = paymentConditions({ plan: 'monthly', trial: true, prices })
  assert.match(monthly.text, /Автоплатёж раз в месяц/)
})

test('возврат с ЮKassa без оплаты не считается полученным платежом', () => {
  assert.equal(trialReturnOutcome({ provider_status: 'pending' }), 'unconfirmed')
  assert.equal(trialReturnOutcome({ provider_status: 'canceled', failure_code: 'expired_on_confirmation' }), 'abandoned')
  // Старый сервер причину не отдаёт: молчим
  assert.equal(trialReturnOutcome({ provider_status: 'canceled' }), 'abandoned')
  assert.equal(trialReturnOutcome({ reason: 'payment_not_found' }), 'abandoned')
  assert.equal(trialReturnOutcome({ reason: 'provider_payment_missing' }), 'unconfirmed')
})

test('отказ банка и прошедшая оплата различаются', () => {
  assert.equal(trialReturnOutcome({ provider_status: 'canceled', failure_code: '3d_secure_failed' }), 'declined')
  assert.equal(trialReturnOutcome({ provider_status: 'succeeded' }), 'processing')
  assert.equal(trialReturnOutcome({ provider_status: 'succeeded', active: true }), 'active')
})

test('без цены или длины пробного с сервера условий нет и оплата закрыта', () => {
  assert.equal(paymentConditions({ plan: 'monthly', trial: true, prices: null, now: NOW }), null)
  assert.equal(
    paymentConditions({ plan: 'monthly', trial: true, prices: { monthly: 299, annual: 1490, trialDays: null }, now: NOW }),
    null
  )
})

test('условия без пробного: сразу списание и автопродление', () => {
  const c = paymentConditions({ plan: 'monthly', trial: false, prices: { monthly: 199, annual: 1490, trialDays: 7 }, now: NOW })
  assert.match(c.text, /Сегодня спишем 199\s₽/)
  assert.match(c.text, /каждый месяц/)
})

test('режим шага оплаты по статусу подписки', () => {
  assert.equal(resolvePayMode({ status: 'none' }), 'trial')
  assert.equal(resolvePayMode(null), 'trial')
  assert.equal(resolvePayMode({ status: 'active', expires_at: '2999-01-01T00:00:00Z' }), 'active')
  assert.equal(resolvePayMode({ status: 'canceled', expires_at: '2999-01-01T00:00:00Z' }), 'active')
  assert.equal(resolvePayMode({ status: 'active', expires_at: '2001-01-01T00:00:00Z' }), 'paid')
  assert.equal(resolvePayMode({ status: 'expired' }), 'paid')
})

test('подписка из магазина: оплату не предлагаем, подсказка по источнику', () => {
  const apple = { status: 'none', entitlement: { active: true, subscription_source: 'app_store' } }
  assert.equal(resolvePayMode(apple), 'store')
  assert.equal(storeSubscriptionSource(apple), 'app_store')
  assert.equal(storeSubscriptionSource({ entitlement: { active: true, subscription_source: 'google_play' } }), 'google_play')
  // подписка сайта, истёкшая или без источника: обычный путь
  assert.equal(storeSubscriptionSource({ entitlement: { active: true, subscription_source: 'website' } }), null)
  assert.equal(storeSubscriptionSource({ entitlement: { active: false, subscription_source: 'app_store' } }), null)
  assert.equal(storeSubscriptionSource({ status: 'none' }), null)
  assert.equal(resolvePayMode({ status: 'none', entitlement: { active: true, subscription_source: 'website' } }), 'trial')
  assert.match(STORE_SUBSCRIPTIONS.app_store.hint, /Настройки/)
  assert.match(STORE_SUBSCRIPTIONS.google_play.hint, /Google Play/)
})
