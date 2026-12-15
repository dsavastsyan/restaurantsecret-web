// Окно «Бесплатный пробный период начался» (решение Дарьи 15.12.2026). Открывается после оплаты и живёт поверх
// сайта: страница под ним успевает смениться на ту, с которой человек пришёл к оформлению.
import { siteAppLink } from './appLinks.js'
import { PD_API_BASE } from '../config/api.js'

export const TRIAL_APP_LINK_TAG = 'site_trial'

// Приложение открывает с сайта только страницы заведений (`/r/<slug>`).
const RESTAURANT_PATH = /^\/(?:restaurants?\/([A-Za-z0-9_-]+)\/menu|r\/([A-Za-z0-9_-]+)(?:\/menu)?)\/?(?:[?#].*)?$/

export function restaurantSlugFromPath(path) {
  const match = RESTAURANT_PATH.exec(String(path || ''))
  return match ? match[1] || match[2] : null
}

/** «Продолжить в приложении»: заведение, которое человек смотрел, открывается в приложении, если оно стоит;
 *  иначе и для остальных страниц — скачивание (сервер сам выбирает магазин по телефону). */
export function continueInAppUrl(returnTo, pdBase = PD_API_BASE) {
  const slug = restaurantSlugFromPath(returnTo)
  return slug ? siteAppLink(slug, TRIAL_APP_LINK_TAG, pdBase) : `${pdBase}/go/${TRIAL_APP_LINK_TAG}`
}

const listeners = new Set()
let pending = null

export function openTrialStarted({ returnTo } = {}) {
  pending = { returnTo: returnTo || null }
  listeners.forEach((listener) => listener(pending))
}

export function closeTrialStarted() {
  pending = null
  listeners.forEach((listener) => listener(null))
}

export function subscribeTrialStarted(listener) {
  listeners.add(listener)
  if (pending) listener(pending)
  return () => listeners.delete(listener)
}
