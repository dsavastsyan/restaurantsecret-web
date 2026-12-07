import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { fetchRestaurantMenus, generateStaticRoutes } from '../scripts/generate-sitemap.js'

const restaurant = { slug: 'bar', name: 'Бар', city: 'Москва', kbjuKind: 'estimated', kbjuPending: true, menuPositions: 2 }
const menu = {
  kbjuKind: 'estimated',
  plainMenu: {
    sections: [],
    no_data: [
      { name: 'Борщ', section: 'Супы', kbju: { reason: 'not_estimated' } },
      { name: 'Лимонад', section: 'Напитки', kbju: { reason: 'not_estimated' } },
    ],
    counts: { total: 2, estimated: 0, no_data: 2 },
  },
}

test('меню только из обычного источника запрашивается с plain=1', async () => {
  const asked = []
  await fetchRestaurantMenus([restaurant, { slug: 'own' }], {
    fetchMenu: async (slug, options) => {
      asked.push([slug, options.plain])
      return {}
    },
    concurrency: 1,
  })
  assert.deepEqual(asked, [['bar', true], ['own', false]])
})

test('страница без расчёта попадает в сборку с блюдами и честным описанием', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rs-plain-'))
  const previous = process.cwd()
  try {
    process.chdir(dir)
    mkdirSync('dist')
    writeFileSync('dist/index.html', '<html><head><title>x</title></head><body><div id="root"></div></body></html>')
    generateStaticRoutes([restaurant], new Map([['bar', menu]]))
    const html = readFileSync('dist/restaurants/bar/menu/index.html', 'utf-8')
    assert.match(html, /<title>Меню Бар: цены, состав блюд и КБЖУ<\/title>/)
    assert.match(html, /2 позиции с ценами\. Ресторан не поделился КБЖУ, мы рассчитываем их и скоро добавим/)
    assert.match(html, /<li>Борщ<\/li>/)
    assert.doesNotMatch(html, /с полным КБЖУ/)
    assert.match(html, /"plain":\{"total":2,"pending":true\}/)
  } finally {
    process.chdir(previous)
    rmSync(dir, { recursive: true, force: true })
  }
})
