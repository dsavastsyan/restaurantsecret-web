import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Вошедший без подписки или с истёкшей должен видеть вход в кабинет в шапке, а не только «Попробовать бесплатно».
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

for (const page of ['src/pages/Landing.jsx', 'src/pages/HowItWorks.jsx', 'src/pages/Tariffs.jsx']) {
  test(`${page}: ссылка на кабинет показывается любому вошедшему`, () => {
    assert.match(read(page), /\{accessToken && <PublicAccountLink className="[^"]+" \/>\}/)
  })
}

test('NavBar: кнопка кабинета не зависит от наличия подписки', () => {
  const source = read('src/components/NavBar.tsx')
  assert.doesNotMatch(source, /token && showAccountAction && !location\.pathname/)
  assert.doesNotMatch(source, /showAccountAction \? \(\s*<AccountButton \/>/)
})
