import test from 'node:test'
import assert from 'node:assert/strict'
import { closeTrialStarted, continueInAppUrl, openTrialStarted, restaurantSlugFromPath, subscribeTrialStarted } from '../src/lib/trialStarted.js'

test('заведение, которое смотрели, открывается в приложении', () => {
  for (const path of ['/restaurants/varenichnaya_No1/menu', '/restaurants/varenichnaya_No1/menu/?city=spb', '/r/varenichnaya_No1', '/r/varenichnaya_No1/menu']) {
    assert.equal(restaurantSlugFromPath(path), 'varenichnaya_No1', path)
    assert.equal(continueInAppUrl(path, 'https://pd.restaurantsecret.ru'), 'https://open.restaurantsecret.ru/r/varenichnaya_No1?p=site_trial')
  }
})

test('с остальных страниц кнопка ведёт на скачивание', () => {
  for (const path of [null, undefined, '/', '/tariffs', '/catalog/spb', '/restaurants/syrovarnya', '/account/subscription']) {
    assert.equal(restaurantSlugFromPath(path), null, String(path))
    assert.equal(continueInAppUrl(path, 'https://pd.restaurantsecret.ru'), 'https://pd.restaurantsecret.ru/go/site_trial')
  }
})

test('окно открывается и закрывается', () => {
  const seen = []
  openTrialStarted({ returnTo: '/tariffs' })
  const off = subscribeTrialStarted((state) => seen.push(state))
  closeTrialStarted()
  off()
  assert.deepEqual(seen, [{ returnTo: '/tariffs' }, null])
})
