import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformSync } from 'esbuild'

import { pickSearchedItems } from '../src/lib/catalogFilters.js'

const source = await readFile(new URL('../src/lib/text.ts', import.meta.url), 'utf8')
const { code } = transformSync(source, { loader: 'ts', format: 'esm' })
const { matchesSearchQuery } = await import(`data:text/javascript,${encodeURIComponent(code)}`)

const found = [
  ['Борщ с говядиной', 'борщ'],
  ['Борщ', 'borsch'],
  ['Борщ', 'борщи'],
  ['Паста карбонара', 'паста'],
  ['Паста карбонара', 'пста'],
  ['Паста карбонара', 'карбанара'],
  ['Паста карбонара', 'карбанару'],
  ['Паста карбонара', 'carbonara'],
  ['Салат «Цезарь»', 'цезар'],
  ['Салат «Цезарь»', 'caesar'],
  ['Салат «Цезарь»', 'салат цезарь'],
  ['Цезарь с курицей', 'куриный'],
  ['Торт «Наполеон»', 'торты'],
  ['Медовый торт', 'тортик'],
  ['Капучино', 'капучина'],
  ['Чизбургер', 'бургер'],
  ['Сырники', 'сыр'],
  ['Пицца Пепперони', 'pepperoni'],
  ['Синнабон', 'си'],
  ['She', 'ши'],
]

const rejected = [
  ['Морс клюквенный', 'борщ'],
  ['Латте', 'паста'],
  ['Пастила', 'паста латте'],
  ['Тост с лососем', 'торт'],
  ['Томатный суп', 'торт'],
  ['Сорбет манго', 'торт'],
  ['Горчица', 'торт'],
  ['Черноморская барабулька', 'морс'],
  ['Шоколадный фондан', 'кола'],
  ['Котлета', 'торт'],
  ['Банка колы', 'паста'],
  ['El gaucho', 'ribambelle'],
]

test('menu search finds typos, translit and inflections', () => {
  for (const [name, query] of found) assert.equal(matchesSearchQuery(name, query), true, `${query} → ${name}`)
})

test('menu search does not match unrelated dishes', () => {
  for (const [name, query] of rejected) assert.equal(matchesSearchQuery(name, query), false, `${query} → ${name}`)
})

test('catalog map keeps what the server found, including other branches of a chain', () => {
  const items = [
    { slug: 'syrovarnya-arbat', chainName: 'Сыроварня' },
    { slug: 'syrovarnya-yug', name: 'Сыроварня' },
    { slug: 'kilim', name: 'Килим' },
  ]
  // Запрос в чужой раскладке: по названию не совпадает ничего, решает ответ сервера.
  const result = pickSearchedItems(items, [{ slug: 'syrovarnya-arbat', chainName: 'Сыроварня' }])
  assert.deepEqual(result, items.slice(0, 2))
})
