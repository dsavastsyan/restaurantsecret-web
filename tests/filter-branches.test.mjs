import test from 'node:test'
import assert from 'node:assert/strict'
import { filterBranches } from '../src/lib/filterBranches.js'

const list = [
  { branch: 'ALAIA', metro: 'Ленинский проспект' },
  { branch: 'AKADEMIK', metro: 'Проспект Вернадского' },
  { branch: 'Зелёный', metro: null },
]

test('пустой запрос возвращает тот же массив', () => assert.equal(filterBranches(list, '  '), list))
test('ищет по названию и метро, ё равно е', () => {
  assert.equal(filterBranches(list, 'alaia').length, 1)
  assert.equal(filterBranches(list, 'проспект').length, 2)
  assert.equal(filterBranches(list, 'зеленый').length, 1)
  assert.equal(filterBranches(list, 'нет такого').length, 0)
})
