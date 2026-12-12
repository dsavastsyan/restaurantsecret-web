import assert from 'node:assert/strict'
import test from 'node:test'

import { extractStylesheets, renderStaticLegalDocument } from '../scripts/lib/static-legal-page.js'

test('из index.html берутся только собранные стили сайта', () => {
  const html = `<!doctype html><head>
    <link rel="icon" href="/favicon.ico" />
    <script type="module" crossorigin src="/assets/index-AbCd1234.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-DvCb2_l3.css">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
  </head>`
  assert.deepEqual(extractStylesheets(html), ['/assets/index-DvCb2_l3.css'])
})

test('страница соглашения — готовый документ без скриптов', () => {
  const html = renderStaticLegalDocument({
    title: 'Пользовательское соглашение — RestaurantSecret',
    description: 'Оферта',
    path: '/legal/',
    bodyHtml: '<main class="legal-page"><h1>Условия</h1></main>',
    stylesheets: ['/assets/index-DvCb2_l3.css'],
  })
  assert.ok(!/<script/i.test(html), 'на странице нет скриптов: она безопасна без cookie Anubis')
  assert.ok(html.includes('<link rel="canonical" href="https://restaurantsecret.ru/legal/" />'))
  assert.ok(html.includes('href="/assets/index-DvCb2_l3.css"'))
  assert.ok(html.includes('<h1>Условия</h1>'))
  assert.ok(!html.includes('favicon.svg'), 'favicon.svg весит 1,4 МБ: на него не ссылаемся')
  assert.ok(html.includes('href="/favicon-96x96.png"'))
  assert.ok(html.includes('<a class="sl-brand" href="/">RestaurantSecret</a>'))
})

test('заголовок и описание экранируются', () => {
  const html = renderStaticLegalDocument({
    title: 'A "b" <c>',
    description: 'x & y',
    path: '/privacy/',
    bodyHtml: '',
    stylesheets: [],
  })
  assert.ok(html.includes('<title>A &quot;b&quot; &lt;c&gt;</title>'))
  assert.ok(html.includes('content="x &amp; y"'))
})
