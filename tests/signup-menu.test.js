import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  SIGNUP_MENU_MAX_AGE_MS,
  buildVerifyOtpBody,
  normalizeSignupMenuSlug,
  readSignupMenuSlug,
  rememberSignupMenuSlug,
} from '../src/lib/signupMenu.js'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)) },
    dump: () => Object.fromEntries(data),
  }
}

const NOW = Date.parse('2026-11-30T12:00:00Z')

test('slug follows the server rule', () => {
  assert.equal(normalizeSignupMenuSlug('kilim'), 'kilim')
  assert.equal(normalizeSignupMenuSlug(' Brasserie-Lambic '), 'brasserie-lambic')
  for (const bad of [undefined, null, 5, {}, '', 'a b', '../etc', 'kilim/menu', 'x'.repeat(101), '-kilim']) {
    assert.equal(normalizeSignupMenuSlug(bad), null)
  }
})

test('the last opened menu is remembered and sent with verify-otp', () => {
  const storage = memoryStorage()
  rememberSignupMenuSlug('kilim', { storage, now: NOW - 5000 })
  rememberSignupMenuSlug('4eaters', { storage, now: NOW - 1000 })
  assert.equal(readSignupMenuSlug({ storage, now: NOW }), '4eaters')
  assert.deepEqual(buildVerifyOtpBody('a@b.ru', '123456', { storage, now: NOW }), {
    email: 'a@b.ru',
    code: '123456',
    signup_menu_slug: '4eaters',
  })
})

test('an unsuitable address does not replace the remembered menu', () => {
  const storage = memoryStorage()
  rememberSignupMenuSlug('kilim', { storage, now: NOW })
  rememberSignupMenuSlug('../etc', { storage, now: NOW })
  rememberSignupMenuSlug(undefined, { storage, now: NOW })
  assert.equal(readSignupMenuSlug({ storage, now: NOW }), 'kilim')
})

test('without a remembered menu the request body is unchanged', () => {
  assert.deepEqual(buildVerifyOtpBody('a@b.ru', '123456', { storage: memoryStorage(), now: NOW }), {
    email: 'a@b.ru',
    code: '123456',
  })
  assert.deepEqual(buildVerifyOtpBody('a@b.ru', '123456', { storage: null, now: NOW }), {
    email: 'a@b.ru',
    code: '123456',
  })
})

test('a stale, future or damaged record is ignored', () => {
  const stale = memoryStorage()
  rememberSignupMenuSlug('kilim', { storage: stale, now: NOW - SIGNUP_MENU_MAX_AGE_MS - 1 })
  assert.equal(readSignupMenuSlug({ storage: stale, now: NOW }), null)

  const future = memoryStorage()
  rememberSignupMenuSlug('kilim', { storage: future, now: NOW + 60 * 60 * 1000 })
  assert.equal(readSignupMenuSlug({ storage: future, now: NOW }), null)

  for (const raw of ['not json', '{"slug":"kilim"}', '{"slug":"a b","at":1}', '"kilim"', '[]']) {
    assert.equal(readSignupMenuSlug({ storage: memoryStorage({ rs_signup_menu: raw }), now: NOW }), null)
  }
})

test('a broken storage never throws', () => {
  const broken = {
    getItem: () => { throw new Error('denied') },
    setItem: () => { throw new Error('quota') },
  }
  assert.doesNotThrow(() => rememberSignupMenuSlug('kilim', { storage: broken, now: NOW }))
  assert.equal(readSignupMenuSlug({ storage: broken, now: NOW }), null)
  assert.deepEqual(buildVerifyOtpBody('a@b.ru', '123456', { storage: broken, now: NOW }), {
    email: 'a@b.ru',
    code: '123456',
  })
})

test('menu page remembers the slug and login page sends it', async () => {
  const menu = await readFile(new URL('../src/pages/Menu.jsx', import.meta.url), 'utf8')
  // Проверка кода вынесена в общий хук: им пользуются страница входа и окно «Вход и подписка».
  const auth = await readFile(new URL('../src/hooks/useEmailCodeAuth.ts', import.meta.url), 'utf8')
  assert.match(menu, /rememberSignupMenuSlug\(slug\)/)
  assert.match(auth, /apiPost<[\s\S]*?>\("\/auth\/verify-otp", buildVerifyOtpBody\(email\.trim\(\), code\)\)/)
})
