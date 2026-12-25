import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Шапка: вошедший без подписки или с истёкшей видит вход в кабинет, а гость на телефоне видит «Войти» с окошком выбора.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

for (const page of ['src/pages/Landing.jsx', 'src/pages/HowItWorks.jsx', 'src/pages/Tariffs.jsx']) {
  test(`${page}: ссылка на кабинет показывается любому вошедшему`, () => {
    const source = read(page)
    assert.match(source, /\{accessToken && <PublicAccountLink className="[^"]+ rs-hide-mobile" \/>\}/)
    assert.match(source, /\{accessToken && <PublicAccountLink className="[^"]+ rs-show-mobile" \/>\}/)
  })

  test(`${page}: гость на телефоне получает одну кнопку «Войти», а не две`, () => {
    const source = read(page)
    assert.match(source, /\{!accessToken && !isReturningUser && <GuestEntryButton className="[^"]+ rs-show-mobile" \/>\}/)
    assert.match(source, /isReturningUser \? "[^"]+" : "[^"]+ rs-hide-mobile"/)
  })
}

test('NavBar: кнопка кабинета не зависит от наличия подписки', () => {
  const source = read('src/components/NavBar.tsx')
  assert.doesNotMatch(source, /token && showAccountAction && !location\.pathname/)
  assert.doesNotMatch(source, /showAccountAction \? \(\s*<AccountButton \/>/)
  assert.match(source, /<GuestEntryButton className="navbar__trial-link rs-show-mobile" \/>/)
})

test('окошко выбора ведёт в окно триала и на вход', () => {
  const source = read('src/components/GuestEntryButton.tsx')
  assert.match(source, /getSubscriptionCheckoutLink\(null, currentPath\)/)
  assert.match(source, /to="\/login"/)
  assert.match(source, /Зарегистрироваться/)
  assert.match(source, /Уже есть аккаунт\?/)
})

test('после оплаты на телефоне предлагаем приложение, Android видит установку APK', () => {
  const source = read('src/components/TrialStartedDialog.jsx')
  assert.match(source, /Удобнее в приложении AnyEat/)
  assert.match(source, /Как установить на Android/)
  assert.match(source, /Скачать APK/)
  assert.match(source, /Остаться на сайте/)
})
