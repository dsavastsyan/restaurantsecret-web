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

// Только путь внутри сайта: адрес приходит из ?next и ?returnTo, то есть из чужой ссылки.
// Браузер читает «\» как «/», а табы и переводы строк выбрасывает, поэтому «/\evil.example»
// ведёт на чужой сайт (GHSA-wrjc-x8rr-h8h6, в react-router 6.x не исправлено).
export function normalizeAppPath(value) {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//')) return null
  if (/[\\\u0000-\u001f]/.test(value)) return null
  return value
}

// Путь, на который нельзя возвращать после входа: сам вход, окно подписки и кабинет подписки.
export function isFlowPath(path) {
  if (!path) return true
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return pathname === '/login' || pathname === SUBSCRIBE_PATH || pathname === '/account/subscription'
}

// Тело запроса согласий. Галочка 1 (обработка ПДн) обязательна для входа: сервер записывает факт, время и версию текста.
// Реклама идёт отдельной галочкой 2.
export function buildConsentBody(marketingChecked) {
  const checked = marketingChecked === true
  return {
    personal_data_advertising: checked,
    marketing_communications: checked,
    consent_version: COMMUNICATION_CONSENT_VERSION,
    pdn_consent: true,
    pdn_consent_version: COMMUNICATION_CONSENT_VERSION,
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

  if (!trialDaysLabel(prices)) return null
  // Короткий текст по решению Дарьи 08.12.2026, без даты первого списания.
  // «3 дня бесплатно» и сумму тарифа здесь не повторяем: они уже стоят на экране.
  return {
    text: `Проверка способа оплаты: спишем 1 ₽ и сразу вернём. Автоплатёж раз в ${periodWord}. Отмена в любой момент в личном кабинете.`,
    button: 'Оформить пробный период',
  }
}

// Что делать после возврата с ЮKassa по ответу sync-trial. Человек мог просто нажать «Назад»,
// поэтому про полученный платёж говорим, только когда оплата действительно прошла.
// 'active' доступ открыт · 'declined' банк или ЮKassa отказали · 'abandoned' платить не стали
// 'unconfirmed' оплата ещё не подтверждена · 'processing' оплата прошла, доступ открывается
export function trialReturnOutcome(sync) {
  if (sync?.active) return 'active'
  const status = sync?.provider_status
  if (status === 'canceled') {
    // Старый сервер причину не отдаёт: тогда молчим
    const reason = sync.failure_code
    return reason && reason !== 'expired_on_confirmation' ? 'declined' : 'abandoned'
  }
  if (status === 'succeeded' || status === 'waiting_for_capture') return 'processing'
  if (sync?.reason === 'payment_not_found') return 'abandoned'
  return 'unconfirmed'
}

// Пока идут повторы автосписания, человек платит по своей цене: сервер отдаёт её в retry_pay_price_rub
// и столько же берёт. Старый сервер поля не отдаёт, тогда цены остаются общими.
export function retryOffer(status) {
  const price = Number(status?.retry_pay_price_rub)
  const plan = status?.plan
  if (!Number.isFinite(price) || price <= 0 || (plan !== 'monthly' && plan !== 'annual')) return null
  return { plan, price }
}

export function withRetryPrice(prices, offer) {
  return prices && offer ? { ...prices, [offer.plan]: offer.price } : prices
}

// Подписка из магазина приложений: на сайте только статус и подсказка, где ею управлять. Тексты вычитал Codex.
export const STORE_SUBSCRIPTIONS = {
  app_store: {
    title: 'Подписка в App Store',
    hint: 'Управляйте подпиской на iPhone или iPad: Настройки → Ваше имя → Подписки',
    linkLabel: 'Открыть подписки',
    linkUrl: 'https://apps.apple.com/account/subscriptions',
  },
  google_play: {
    title: 'Подписка в Google Play',
    hint: 'Управляйте подпиской в Google Play: профиль → Платежи и подписки → Подписки',
    linkLabel: 'Открыть подписки',
    linkUrl: 'https://play.google.com/store/account/subscriptions',
  },
}
export const STORE_STATUS_LABEL = 'Активна'

export function storeSubscriptionSource(status) {
  const entitlement = status?.entitlement
  if (entitlement?.active !== true) return null
  const source = entitlement.subscription_source
  return source === 'app_store' || source === 'google_play' ? source : null
}

// Что показать на шаге оплаты по ответу /api/subscriptions/status.
export function resolvePayMode(status) {
  if (storeSubscriptionSource(status)) return 'store'
  const value = typeof status?.status === 'string' ? status.status.trim().toLowerCase() : 'none'
  const expiresAt = status?.expires_at ? new Date(status.expires_at) : null
  const expired = expiresAt && !Number.isNaN(expiresAt.getTime()) && expiresAt < new Date()
  if ((value === 'active' || value === 'canceled') && !expired) return 'active'
  if (value === 'none' || !value) return 'trial'
  return 'paid'
}
