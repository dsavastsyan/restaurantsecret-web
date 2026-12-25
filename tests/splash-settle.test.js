import test from 'node:test'
import assert from 'node:assert/strict'

import { isLoadingText } from '../src/lib/pageSettle.js'

test('сообщения о загрузке держат заставку', () => {
  for (const text of ['Загружаем меню…', 'Загружаем избранное...', 'Загрузка...', 'Загрузка блюд…', 'Ищем…', 'Ищем в базе продуктов...']) {
    assert.equal(isLoadingText(text), true, text)
  }
})

test('обычные подписи со словом «Ищем» заставку не держат', () => {
  for (const text of ['Ищем рестораны в', 'Ищем рестораны и блюда в', 'Ищем от центральной точки выбранного города.', '']) {
    assert.equal(isLoadingText(text), false, text)
  }
})
