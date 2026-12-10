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

let featureFlagsPromise

export function parseFeatureFlags(data) {
  const flags = data?.data?.feature_flags ?? data?.feature_flags
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return {}
  return flags
}

export function isGoalCalcV2EnabledForFlags(flags) {
  return flags?.[GOAL_CALC_V2] === true
}

export async function loadFeatureFlags(fetchImplementation = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImplementation(`${PD_API_BASE}/api/v1/mobile-config?platform=web`, {
      signal: controller.signal,
    })
    if (!response.ok) return {}
    return parseFeatureFlags(await response.json())
  } catch {
    return {}
  } finally {
    clearTimeout(timeout)
  }
}

export function fetchFeatureFlags() {
  if (!featureFlagsPromise) featureFlagsPromise = loadFeatureFlags()
  return featureFlagsPromise
}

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
