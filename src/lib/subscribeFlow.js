// Окно «Вход и подписка» и страница входа: общие правила без React, чтобы их можно было проверить тестами.
import { formatRub, trialDaysLabel } from './subscriptionPrices.js'

export const SUBSCRIBE_PATH = '/subscribe'
// Куда вернуть после оплаты: хранится на время одной вкладки, пока человек на странице ЮKassa.
export const SUBSCRIBE_RETURN_KEY = 'rs_subscribe_return_to'

// Версия текста согласий. Меняется при любой правке формулировок галочек.
// 2026-12-03: галочка 1 только про обработку персональных данных (без рекламы), реклама отдельно.
export const COMMUNICATION_CONSENT_VERSION = 'restaurantsecret-communications-2026-12-03'

export const OTP_RESEND_SECONDS = 60
// Те же значения, что на странице кабинета (pages/account/Subscription.tsx).
export const TRIAL_PROMO_CODE = 'RS7FREE'
export const PENDING_TRIAL_PAYMENT_KEY = 'rs_pending_intro_trial_payment_id'

// Ссылка на окно подписки: окно открывается поверх страницы, с которой нажали кнопку.
export function buildSubscribeLink(sourcePath) {
  const returnTo = normalizeAppPath(sourcePath)
  if (!returnTo || isFlowPath(returnTo)) return { to: SUBSCRIBE_PATH, state: undefined }
  const url = new URL(returnTo, 'https://rs.local')
  return {
    to: SUBSCRIBE_PATH,
    state: {
      from: returnTo,
      returnTo,
      backgroundLocation: { pathname: url.pathname, search: url.search, hash: url.hash, state: null, key: 'subscribe-bg' }
    }
  }
}

const HOUR_MS = 60 * 60 * 1000

export function normalizeAppPath(value) {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//')) return null
  return value
}

// Путь, на который нельзя возвращать после входа: сам вход, окно подписки и кабинет подписки.
export function isFlowPath(path) {
  if (!path) return true
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return pathname === '/login' || pathname === SUBSCRIBE_PATH || pathname === '/account/subscription'
}

// Тело запроса согласий. Галочка 1 (обработка ПДн) обязательна для входа и отдельно не сохраняется:
// сервер хранит только два необязательных выбора. Реклама идёт одной галочкой 2.
export function buildConsentBody(marketingChecked) {
  const checked = marketingChecked === true
  return {
    personal_data_advertising: checked,
    marketing_communications: checked,
    consent_version: COMMUNICATION_CONSENT_VERSION,
  }
}

// Дата первого списания после пробного периода. trialDays с сервера.
export function firstChargeDate(trialDays, now = new Date()) {
  const days = Number(trialDays)
  if (!Number.isFinite(days) || days <= 0) return null
  return new Date(now.getTime() + days * 24 * HOUR_MS)
}

export function formatDayMonth(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)
}

const PERIOD_WORD = { monthly: 'месяц', annual: 'год' }

// Строка условий перед оплатой (тексты Codex, 2026-12-03). Без числа пробного или цены с сервера возвращает null:
// такую строку не показываем, кнопка оплаты тоже закрыта.
export function paymentConditions({ plan, trial, prices, now = new Date() }) {
  if (!prices) return null
  const periodWord = PERIOD_WORD[plan]
  if (!periodWord) return null
  const price = plan === 'annual' ? prices.annual : prices.monthly
  if (!Number.isFinite(price) || price <= 0) return null
  const priceLabel = formatRub(price)

  if (!trial) {
    return {
      text: `Сегодня спишем ${priceLabel}. Затем подписка продлевается автоматически каждый ${periodWord}. Отменить можно в личном кабинете в любой момент до следующего списания.`,
      button: `Оплатить ${priceLabel}`,
    }
  }

  const trialLabel = trialDaysLabel(prices)
  const chargeDate = formatDayMonth(firstChargeDate(prices.trialDays, now))
  if (!trialLabel || !chargeDate) return null
  return {
    text: `Сейчас спишем 1 ₽ и сразу вернём — это проверка карты. Пробный период ${trialLabel} бесплатно. Первое списание ${priceLabel} — ${chargeDate}, затем подписка продлевается автоматически каждый ${periodWord}. Отменить можно в личном кабинете в любой момент до списания.`,
    button: 'Начать пробный период',
  }
}

// Что показать на шаге оплаты по ответу /api/subscriptions/status.
export function resolvePayMode(status) {
  const value = typeof status?.status === 'string' ? status.status.trim().toLowerCase() : 'none'
  const expiresAt = status?.expires_at ? new Date(status.expires_at) : null
  const expired = expiresAt && !Number.isNaN(expiresAt.getTime()) && expiresAt < new Date()
  if ((value === 'active' || value === 'canceled') && !expired) return 'active'
  if (value === 'none' || !value) return 'trial'
  return 'paid'
}
