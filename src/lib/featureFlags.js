import { PD_API_BASE } from '../config/api.js'

const GOAL_CALC_V2 = 'goal_calc_v2'
// Обычные меню с нашей оценкой КБЖУ по составу (`?plain=1`), pd-api lib/plain-menus-flags.js.
const PLAIN_MENUS = 'plain_menus'
// Кнопки «Заказать» и «Забронировать», pd-api lib/partner-links-flags.js.
const PARTNER_LINKS = 'partner_links'
// Блок «в приложение AnyEat» на странице меню, pd-api lib/site-link-flags.js.
const SITE_APP_BLOCK = 'site_app_block'
// A timeout caches empty flags for the whole session; staging often takes over 1.5s.
const REQUEST_TIMEOUT_MS = 5000
// Последний ответ сервера живёт в браузере: меню и каталог не ждут настроек перед
// запросом данных. Дольше суток ему не верим и сначала спрашиваем сервер.
export const FEATURE_FLAGS_STORAGE_KEY = 'rs_feature_flags'
export const FEATURE_FLAGS_MAX_AGE_MS = 24 * 60 * 60 * 1000

export function parseFeatureFlags(data) {
  const flags = data?.data?.feature_flags ?? data?.feature_flags
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return {}
  return flags
}

export function isGoalCalcV2EnabledForFlags(flags) {
  return flags?.[GOAL_CALC_V2] === true
}

// null - сервер не дал настроек: такой ответ не запоминаем.
async function requestFeatureFlags(fetchImplementation = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImplementation(`${PD_API_BASE}/api/v1/mobile-config?platform=web`, {
      signal: controller.signal,
    })
    if (!response.ok) return null
    const data = await response.json()
    const flags = data?.data?.feature_flags ?? data?.feature_flags
    return flags && typeof flags === 'object' ? parseFeatureFlags(data) : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function loadFeatureFlags(fetchImplementation, timeoutMs) {
  return (await requestFeatureFlags(fetchImplementation, timeoutMs)) ?? {}
}

function browserStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function readStoredFlags(storage, now) {
  try {
    const stored = JSON.parse(storage?.getItem(FEATURE_FLAGS_STORAGE_KEY))
    if (!stored?.flags || typeof stored.flags !== 'object') return null
    return now - stored.at < FEATURE_FLAGS_MAX_AGE_MS ? stored.flags : null
  } catch {
    return null
  }
}

function storeFlags(storage, flags, now) {
  try {
    storage?.setItem(FEATURE_FLAGS_STORAGE_KEY, JSON.stringify({ at: now, flags }))
  } catch {
    // Закрытое или полное хранилище: в следующий раз подождём сервер, как раньше.
  }
}

/**
 * Настройки функций для одной загрузки сайта: запомненные отдаются сразу, свежие
 * запрашиваются в фоне и достаются всем, кто спросит после ответа.
 */
export function createFeatureFlagsSource({
  getStorage = browserStorage,
  fetchImplementation,
  now = Date.now,
} = {}) {
  let current
  return () => {
    if (current) return current
    const storage = getStorage()
    const stored = readStoredFlags(storage, now())
    const fresh = requestFeatureFlags(fetchImplementation).then((flags) => {
      if (!flags) return stored ?? {}
      storeFlags(storage, flags, now())
      current = Promise.resolve(flags)
      return flags
    })
    current = stored ? Promise.resolve(stored) : fresh
    return current
  }
}

export const fetchFeatureFlags = createFeatureFlagsSource()

export async function isGoalCalcV2Enabled() {
  return isGoalCalcV2EnabledForFlags(await fetchFeatureFlags())
}

export function isPlainMenusEnabledForFlags(flags) {
  return flags?.[PLAIN_MENUS] === true
}

export async function isPlainMenusEnabled() {
  return isPlainMenusEnabledForFlags(await fetchFeatureFlags())
}

export function isPartnerLinksEnabledForFlags(flags) {
  return flags?.[PARTNER_LINKS] === true
}

export async function isPartnerLinksEnabled() {
  return isPartnerLinksEnabledForFlags(await fetchFeatureFlags())
}

export function isSiteAppBlockEnabledForFlags(flags) {
  return flags?.[SITE_APP_BLOCK] === true
}

export async function isSiteAppBlockEnabled() {
  return isSiteAppBlockEnabledForFlags(await fetchFeatureFlags())
}
