import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildConsentBody,
  buildSubscribeLink,
  firstChargeDate,
  isFlowPath,
  paymentConditions,
  resolvePayMode,
  storeSubscriptionSource,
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

test('условия пробного: цена, периодичность и дата берутся из ответа сервера', () => {
  const prices = { monthly: 299, annual: 1490, trialDays: 3 }
  const c = paymentConditions({ plan: 'annual', trial: true, prices, now: NOW })
  assert.match(c.text, /спишем и вернём 1 ₽/)
  assert.match(c.text, /13 декабря: спишем 1\s490\s₽/)
  assert.match(c.text, /Автоплатёж раз в год/)
  assert.match(c.text, /Отмена до даты списания: личный кабинет/)
  assert.equal(c.button, 'Оформить пробный период')
  // «3 дня бесплатно» уже стоит над текстом, внутри не повторяем
  assert.doesNotMatch(c.text, /бесплатно/)
  const monthly = paymentConditions({ plan: 'monthly', trial: true, prices, now: NOW })
  assert.match(monthly.text, /спишем 299\s₽/)
  assert.match(monthly.text, /Автоплатёж раз в месяц/)
  const week = paymentConditions({ plan: 'monthly', trial: true, prices: { ...prices, trialDays: 7 }, now: NOW })
  assert.match(week.text, /17 декабря: спишем 299\s₽/)
  assert.ok(c.text.length <= 140, 'условия должны помещаться в 2-3 строки')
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
