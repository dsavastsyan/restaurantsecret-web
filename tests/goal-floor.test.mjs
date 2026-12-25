import assert from 'node:assert/strict'
import test from 'node:test'
import { calorieFloor } from '../src/lib/goalFloor.js'

const teen = { gender: 'female', age: 16, weight: 55, height: 165, activity_level: 'medium' }

test('младше 18: граница равна норме, которая держит вес', () => {
  // (10*55 + 6.25*165 - 5*16 - 161) * 1.6, как на сервере
  assert.equal(calorieFloor(teen), 2144)
})

test('ИМТ ниже 18,5 у взрослого тоже даёт границу', () => {
  assert.equal(calorieFloor({ gender: 'female', age: 30, weight: 48, height: 165, activity_level: 'low' }), 1680)
})

test('взрослому с обычным ИМТ и при неполной анкете границы нет', () => {
  assert.equal(calorieFloor({ ...teen, age: 30, weight: 60 }), null)
  assert.equal(calorieFloor({ ...teen, weight: null }), null)
  assert.equal(calorieFloor(null), null)
})
