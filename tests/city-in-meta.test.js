import test from 'node:test'
import assert from 'node:assert/strict'
import { CITY_GENITIVE, CITY_PREPOSITIONAL, cityCatalogDescription, nameWithCity, seoTextWithCity } from '../src/lib/cityCatalog.js'

test('у каждого города, кроме Москвы, есть предложный падеж', () => {
  assert.deepEqual(Object.keys(CITY_GENITIVE).filter((city) => city !== 'Москва' && !CITY_PREPOSITIONAL[city]), [])
})

test('город добавляется к названию вне Москвы', () => {
  assert.equal(nameWithCity('Coffeeboom', 'Алматы'), 'Coffeeboom в Алматы')
  assert.equal(nameWithCity('Чико', 'Санкт-Петербург'), 'Чико в Санкт-Петербурге')
  assert.equal(nameWithCity('Чико', 'Владимир'), 'Чико во Владимире')
})

test('Москва, пустой город и город в названии не меняются', () => {
  assert.equal(nameWithCity('Чико', 'Москва'), 'Чико')
  assert.equal(nameWithCity('Чико', undefined), 'Чико')
  assert.equal(nameWithCity('Астана Нан (Астана)', 'Астана'), 'Астана Нан (Астана)')
})

test('описание города: вне Москвы говорит о расчёте по составу', () => {
  assert.match(cityCatalogDescription('Алматы', 248), /в 248 ресторанах Алматы.*по составу/)
  assert.doesNotMatch(cityCatalogDescription('Москва', 900), /по составу/)
})

test('город дописывается в заголовок из базы', () => {
  assert.equal(seoTextWithCity('Меню Нуар: цены и состав блюд', 'Нуар', 'Уфа'), 'Меню Нуар в Уфе: цены и состав блюд')
  assert.equal(seoTextWithCity('Меню Нуар в Уфе: цены', 'Нуар', 'Уфа'), 'Меню Нуар в Уфе: цены')
  assert.equal(seoTextWithCity('Нуар: кухня Казани', 'Нуар', 'Казань'), 'Нуар: кухня Казани')
  assert.equal(seoTextWithCity('Меню Нуар: цены', 'Нуар', 'Москва'), 'Меню Нуар: цены')
  assert.equal(seoTextWithCity(undefined, 'Нуар', 'Уфа'), undefined)
})
