// Цены подписки для НОВЫХ покупателей берём с сервера (GET /api/subscriptions/prices),
// чтобы смена цены не требовала правки сайта. Если ручка не ответила, числа месяца не показываем:
// после смены цены старое число было бы обманом, а пустое место честно.
// Годовой тариф не меняется, запасное значение только на случай ответа без поля annual.
export const FALLBACK_ANNUAL_PRICE_RUB = 1490
// Цена действующих месячных подписок. Нужна только для старого ответа /status без price_rub.
export const LEGACY_MONTHLY_PRICE_RUB = 199

const FETCH_TIMEOUT_MS = 5000

const isPrice = (value) => Number.isFinite(value) && value > 0

// Приводит ответ ручки к { monthly, annual } или null, если месячной цены нет.
export function normalizePrices(payload) {
  const monthly = Number(payload?.monthly)
  if (!payload || payload.ok === false || !isPrice(monthly)) return null
  const annual = Number(payload.annual)
  const trial = Math.round(Number(payload.trial_days))
  return {
    monthly: Math.round(monthly),
    annual: isPrice(annual) ? Math.round(annual) : FALLBACK_ANNUAL_PRICE_RUB,
    // Длина пробного с сервера. Нет поля (старый сервер): числа не показываем.
    trialDays: Number.isFinite(trial) && trial > 0 && trial <= 30 ? trial : null
  }
}

// «3 дня», «7 дней», «21 день». Без числа с сервера возвращает fallback.
export function trialDaysLabel(prices, fallback = '') {
  const n = prices?.trialDays
  if (!n) return fallback
  const mod10 = n % 10
  const mod100 = n % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней'
  return `${n} ${word}`
}

// «3 дня бесплатно» или нейтральная фраза, пока число не пришло.
export function trialFreeLabel(prices, neutral = 'Пробный период бесплатно') {
  const days = trialDaysLabel(prices)
  return days ? `${days} бесплатно` : neutral
}

export function formatRub(value) {
  if (!Number.isFinite(value)) return ''
  // Неразрывный пробел перед ₽: число и знак рубля не должны разъезжаться по строкам.
  return `${new Intl.NumberFormat('ru-RU').format(Math.round(value))}\u00a0₽`
}

// «299 ₽/мес» или запасная фраза без числа.
export function monthlyLabel(prices, fallback = '') {
  return prices ? `${formatRub(prices.monthly)}/мес` : fallback
}

export function annualSavingRub(prices) {
  if (!prices) return null
  const saving = prices.monthly * 12 - prices.annual
  return saving > 0 ? saving : null
}

export function formatPerDay(prices) {
  if (!prices) return ''
  const value = Math.round((prices.monthly / 30) * 10) / 10
  return `${String(value).replace('.', ',')} ₽`
}

let cached = null
let inflight = null

export function fetchSubscriptionPrices(baseUrl = '', fetchImpl = globalThis.fetch) {
  if (cached) return Promise.resolve(cached)
  if (inflight) return inflight
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null
  inflight = Promise.resolve()
    .then(() => fetchImpl(`${baseUrl}/api/subscriptions/prices`, { signal: controller?.signal }))
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      cached = normalizePrices(json)
      return cached
    })
    .catch(() => null)
    .finally(() => {
      if (timer) clearTimeout(timer)
      inflight = null
    })
  return inflight
}

export function resetSubscriptionPricesCache() {
  cached = null
  inflight = null
}
