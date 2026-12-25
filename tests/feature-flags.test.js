import assert from 'node:assert/strict'
import test from 'node:test'

import {
  createFeatureFlagsSource,
  FEATURE_FLAGS_MAX_AGE_MS,
  FEATURE_FLAGS_STORAGE_KEY,
  isGoalCalcV2EnabledForFlags,
  isPlainMenusEnabledForFlags,
  loadFeatureFlags,
  parseFeatureFlags,
} from '../src/lib/featureFlags.js'

test('разбирает флаги из ответа mobile-config', () => {
  assert.deepEqual(parseFeatureFlags({ feature_flags: { goal_calc_v2: true, another: false } }), {
    goal_calc_v2: true,
    another: false,
  })
})

test('читает plain_menus из data в текущем ответе mobile-config', async () => {
  const flags = await loadFeatureFlags((_url, { signal }) => new Promise((resolve, reject) => {
    // Staging mobile-config takes about 1.7 seconds from the Pages preview.
    const timer = setTimeout(() => resolve({
      ok: true,
      json: async () => ({ ok: true, data: { feature_flags: { plain_menus: true } } }),
    }), 1700)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new Error('request aborted'))
    }, { once: true })
  }))

  assert.equal(isPlainMenusEnabledForFlags(flags), true)
})

test('по умолчанию goal_calc_v2 выключен', () => {
  assert.equal(isGoalCalcV2EnabledForFlags({}), false)
  assert.equal(isGoalCalcV2EnabledForFlags({ goal_calc_v2: false }), false)
  assert.equal(isGoalCalcV2EnabledForFlags({ goal_calc_v2: true }), true)
})

test('ошибка загрузки выключает флаги', async () => {
  const flags = await loadFeatureFlags(async () => {
    throw new Error('Сеть недоступна')
  })

  assert.deepEqual(flags, {})
  assert.equal(isGoalCalcV2EnabledForFlags(flags), false)
})

function memoryStorage(initial) {
  const values = new Map(Object.entries(initial || {}))
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

const stored = (flags, at) => memoryStorage({ [FEATURE_FLAGS_STORAGE_KEY]: JSON.stringify({ at, flags }) })
const saved = (storage) => JSON.parse(storage.getItem(FEATURE_FLAGS_STORAGE_KEY))?.flags
const answer = (body) => async () => ({ ok: true, json: async () => body })

test('запомненные настройки отдаются, не дожидаясь сервера, свежие заменяют их после ответа', async () => {
  const storage = stored({ plain_menus: true }, 1000)
  let respond
  const source = createFeatureFlagsSource({
    getStorage: () => storage,
    now: () => 2000,
    fetchImplementation: () => new Promise((resolve) => { respond = resolve }),
  })

  assert.deepEqual(await source(), { plain_menus: true })

  respond({ ok: true, json: async () => ({ feature_flags: { plain_menus: false } }) })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(await source(), { plain_menus: false })
  assert.deepEqual(saved(storage), { plain_menus: false })
})

test('без запомненных настроек ждём сервер и запоминаем ответ', async () => {
  const storage = memoryStorage()
  const source = createFeatureFlagsSource({ getStorage: () => storage, fetchImplementation: answer({ feature_flags: { plain_menus: true } }) })

  assert.deepEqual(await source(), { plain_menus: true })
  assert.deepEqual(saved(storage), { plain_menus: true })
})

test('настройки старше суток не используются', async () => {
  const storage = stored({ plain_menus: true }, 0)
  const source = createFeatureFlagsSource({
    getStorage: () => storage,
    now: () => FEATURE_FLAGS_MAX_AGE_MS + 1,
    fetchImplementation: answer({ feature_flags: { plain_menus: false } }),
  })

  assert.deepEqual(await source(), { plain_menus: false })
})

test('сбой и ответ без настроек не стирают запомненное', async () => {
  for (const fetchImplementation of [async () => { throw new Error('Сеть недоступна') }, async () => ({ ok: false }), answer({ ok: true })]) {
    const storage = stored({ plain_menus: true }, 1000)
    const source = createFeatureFlagsSource({ getStorage: () => storage, now: () => 2000, fetchImplementation })

    await source()
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(await source(), { plain_menus: true })
    assert.deepEqual(saved(storage), { plain_menus: true })
  }
})
