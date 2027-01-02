import test from 'node:test'
import assert from 'node:assert/strict'

import { existingRestaurantLinks, normalizeHintCity } from '../src/lib/existingRestaurants.js'

test('сеть ведёт на страницу сети с городом, одиночный ресторан - на меню', () => {
  const links = existingRestaurantLinks([
    { name: 'Surf coffee', slug: 'surf-coffee-arts', chainSlug: 'surf-coffee' },
    { name: 'Surf coffee', slug: 'surf-coffee-amur', chainSlug: 'surf-coffee' },
    { name: 'Loona', slug: 'loona' },
  ], 'Сочи')

  assert.deepEqual(links, [
    { name: 'Surf coffee', href: `/restaurants/surf-coffee/?city=${encodeURIComponent('Сочи')}` },
    { name: 'Loona', href: '/restaurants/loona/menu/' },
  ])
})

test('не больше трёх подсказок и пустой ответ не ломает', () => {
  const many = ['a', 'b', 'c', 'd'].map((slug) => ({ name: slug, slug }))
  assert.equal(existingRestaurantLinks(many).length, 3)
  assert.deepEqual(existingRestaurantLinks(undefined), [])
})

test('город из формы получает заглавную букву', () => {
  assert.equal(normalizeHintCity(' москва '), 'Москва')
  assert.equal(normalizeHintCity(''), '')
})
