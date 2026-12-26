import test from 'node:test'
import assert from 'node:assert/strict'
import { cityCountries, wholeRegions, wholeTitle } from '../src/lib/cityTree.js'
import { citySlug } from '../src/lib/cityCatalog.js'
import { parseCatalogFilterState } from '../src/lib/catalogFilterParams.js'

const city = (name, region, country = 'Россия') => ({ id: name, name, country, region, center: { lat: 55, lon: 37 } })
const cities = [city('Химки', 'Московская область'), city('Москва', null), city('Реутов', 'Московская область'), city('Минск', null, 'Беларусь')]

test('Россия первой, Москва и Московская область в начале, область раскрывается', () => {
  const [russia, belarus] = cityCountries(cities)
  assert.equal(belarus.name, 'Беларусь')
  assert.deepEqual(russia.entries.map((entry) => entry.name || entry.city.name), ['Москва', 'Московская область'])
  assert.deepEqual(wholeRegions(cities).map((item) => item.id), ['region:Московская область'])
  assert.equal(wholeTitle('Краснодарский край'), 'Весь край')
  assert.equal(citySlug('region:Московская область'), 'region-moskovskaya-oblast')
})

test('по умолчанию каталог открывается без фильтра по месту', () => {
  const state = parseCatalogFilterState(new URLSearchParams())
  assert.equal(state.locationMode, null)
  assert.equal(state.radiusKm, null)
})
