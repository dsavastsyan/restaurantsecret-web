import test from 'node:test'
import assert from 'node:assert/strict'

import { scrubEvent, scrubText, scrubUrl, SENTRY_PRIVACY_OPTIONS } from '../src/lib/sentryScrub.js'

test('у адреса отрезаются параметры и часть после #', () => {
  assert.equal(
    scrubUrl('https://restaurantsecret.ru/catalog/?q=куриный суп&catalog_radius=3#tgWebAppData=user'),
    'https://restaurantsecret.ru/catalog/',
  )
  assert.equal(scrubUrl('/api/catalog/search/suggest?query=бур'), '/api/catalog/search/suggest')
})

test('секретная часть персональных ссылок заменяется', () => {
  const cases = {
    'https://restaurantsecret.ru/promo/Ab12.cd?l=2': 'https://restaurantsecret.ru/promo/:token',
    '/unsubscribe/Ab12cd': '/unsubscribe/:token',
    '/qr/Ab12cd': '/qr/:token',
    '/api/menu-qr/Ab12cd': '/api/menu-qr/:token',
    '/api/email/unsubscribe/Ab12cd': '/api/email/unsubscribe/:token',
    '/api/promo/link/Ab12cd/redeem': '/api/promo/link/:token/redeem',
    '/eyJhbGciOi.eyJzdWIiOj.c2lnbmF0/subscription': '/:token/subscription',
  }
  for (const [input, expected] of Object.entries(cases)) {
    assert.equal(scrubUrl(input), expected, input)
  }
})

test('обычные пути не меняются', () => {
  for (const path of ['/restaurants/surf-coffee/menu/', '/account/subscription', '/api/promos/active']) {
    assert.equal(scrubUrl(path), path)
  }
})

test('адреса внутри текста чистятся, остальной текст остаётся', () => {
  assert.equal(
    scrubText('[apiGet] http://127.0.0.1:8788/restaurants/x/menu?city=Москва&plain=1 failed'),
    '[apiGet] http://127.0.0.1:8788/restaurants/x/menu failed',
  )
  assert.equal(scrubText("Cannot read properties of undefined? (reading 'a')"), "Cannot read properties of undefined? (reading 'a')")
})

test('чистится всё событие и исходный объект не меняется', () => {
  const event = {
    request: {
      url: 'https://restaurantsecret.ru/unsubscribe/SECRET?x=1',
      headers: { Referer: 'https://yandex.ru/search/?text=секрет', 'User-Agent': 'UA' },
    },
    breadcrumbs: [
      { category: 'fetch', data: { url: '/api/city-preference?visitor_id=SECRET', status_code: 200 } },
      { category: 'navigation', data: { from: '/catalog?q=SECRET', to: '/promo/SECRET' } },
      { category: 'console', message: 'bad /api/search?query=SECRET', data: { arguments: ['/qr/SECRET'] } },
    ],
    exception: { values: [{ value: 'Failed to load /menu-qr/SECRET', stacktrace: { frames: [{ filename: '/unsubscribe/SECRET', lineno: 1 }] } }] },
  }
  const original = structuredClone(event)

  const scrubbed = scrubEvent(event)

  assert.doesNotMatch(JSON.stringify(scrubbed), /SECRET|секрет/)
  assert.equal(scrubbed.request.headers['User-Agent'], 'UA')
  assert.equal(scrubbed.breadcrumbs[0].data.status_code, 200)
  assert.deepEqual(event, original)
})

test('IP не определяется, отметки о визитах отключены', () => {
  assert.equal(SENTRY_PRIVACY_OPTIONS.dataCollection.userInfo, false)
  assert.deepEqual(
    SENTRY_PRIVACY_OPTIONS.integrations([{ name: 'Breadcrumbs' }, { name: 'BrowserSession' }]),
    [{ name: 'Breadcrumbs' }],
  )
})
