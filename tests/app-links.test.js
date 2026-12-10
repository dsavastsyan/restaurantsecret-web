import assert from 'node:assert/strict'
import test from 'node:test'

import { appBlockIndex, siteAppLink, taggedStoreUrl, visitorDevice } from '../src/lib/appLinks.js'
import { isSiteAppBlockEnabledForFlags } from '../src/lib/featureFlags.js'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile'

test('устройство определяется так же, как на сервере', () => {
  assert.equal(visitorDevice(IPHONE), 'ios')
  assert.equal(visitorDevice(ANDROID), 'android')
  assert.equal(visitorDevice(IPAD_DESKTOP), 'desktop')
  assert.equal(visitorDevice(''), 'desktop')
})

test('через /go идёт только магазин телефона посетителя', () => {
  const base = { directUrl: 'https://example.com/app', tag: 'site_modal', pdBase: 'https://pd.restaurantsecret.ru' }
  assert.equal(
    taggedStoreUrl({ ...base, store: 'ios', device: 'ios' }),
    'https://pd.restaurantsecret.ru/go/site_modal',
  )
  assert.equal(taggedStoreUrl({ ...base, store: 'android', device: 'ios' }), base.directUrl)
  assert.equal(taggedStoreUrl({ ...base, store: 'ios', device: 'desktop' }), base.directUrl)
})

test('кнопка блока ведёт на open., на staging — на staging-open.', () => {
  assert.equal(
    siteAppLink('varenichnaya_No1', 'menu_block', 'https://pd.restaurantsecret.ru'),
    'https://open.restaurantsecret.ru/r/varenichnaya_No1?p=menu_block',
  )
  assert.equal(
    siteAppLink('loona', 'menu_block', 'https://staging-pd.restaurantsecret.ru'),
    'https://staging-open.restaurantsecret.ru/r/loona?p=menu_block',
  )
})

test('блок стоит после третьего блюда, а при меньшем числе после последнего', () => {
  assert.equal(appBlockIndex(0), null)
  assert.equal(appBlockIndex(1), 0)
  assert.equal(appBlockIndex(2), 1)
  assert.equal(appBlockIndex(3), 2)
  assert.equal(appBlockIndex(40), 2)
})

test('без флага site_app_block блока нет', () => {
  assert.equal(isSiteAppBlockEnabledForFlags({}), false)
  assert.equal(isSiteAppBlockEnabledForFlags({ site_app_block: false }), false)
  assert.equal(isSiteAppBlockEnabledForFlags({ site_app_block: true }), true)
})
