// Конец цены 199 ₽ для нового месяца: 23:59:59 7 декабря 2026 по Москве.
// Дату сервер наружу не отдаёт (MONTHLY_PRICE_299_FROM живёт в окружении pd-api), поэтому она здесь константой.
// Расхождения безопасны: как только /api/subscriptions/prices отдал 299 ₽, предупреждение исчезает само.
export const PRICE_DEADLINE_ISO = '2026-12-07T20:59:59Z'
export const PRICE_DEADLINE_MS = Date.parse(PRICE_DEADLINE_ISO)

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000
const PREVIEW_KEY = 'rs_price_deadline_preview'
const PROD_HOSTS = new Set(['restaurantsecret.ru', 'www.restaurantsecret.ru'])

// Проверка на staging: ?price_deadline=2026-12-05T10:00:00Z подставляет конец отсчёта.
// На боевых адресах параметр игнорируется.
export function resolveDeadlineMs({ search = '', hostname = '', storage = null } = {}) {
  if (PROD_HOSTS.has(hostname)) return { deadlineMs: PRICE_DEADLINE_MS, preview: false }
  let raw = new URLSearchParams(search).get('price_deadline')
  try {
    if (raw) storage?.setItem(PREVIEW_KEY, raw)
    else raw = storage?.getItem(PREVIEW_KEY) || null
  } catch { /* storage can be disabled */ }
  const parsed = raw ? Date.parse(raw) : NaN
  return Number.isFinite(parsed)
    ? { deadlineMs: parsed, preview: true }
    : { deadlineMs: PRICE_DEADLINE_MS, preview: false }
}

// phase: 'more' (больше суток), 'last' (последний день), 'ended' (отсчёт закончился).
export function computeCountdown(nowMs, deadlineMs) {
  const left = deadlineMs - nowMs
  if (left <= 0) return { phase: 'ended', days: 0, hours: 0, minutes: 0 }
  const days = Math.floor(left / DAY_MS)
  const hours = Math.floor((left % DAY_MS) / HOUR_MS)
  const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS)
  return { phase: left < DAY_MS ? 'last' : 'more', days, hours, minutes }
}

export function pluralRu(n, one, few, many) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

// Части таймера для показа: в последний день только часы и минуты.
export function timerParts(countdown) {
  const parts = []
  if (countdown.phase === 'more') {
    parts.push({ value: countdown.days, label: pluralRu(countdown.days, 'день', 'дня', 'дней') })
  }
  parts.push({ value: countdown.hours, label: pluralRu(countdown.hours, 'час', 'часа', 'часов') })
  parts.push({ value: countdown.minutes, label: pluralRu(countdown.minutes, 'минута', 'минуты', 'минут') })
  return parts
}

// Тексты с доски Дины (вычитал Codex, форма «Вы»).
export const PRICE_COPY = {
  more: {
    strip: 'Успейте оформить за 199 ₽ в месяц до 23:59 7 декабря по Москве. С 8 декабря месяц стоит 299 ₽',
    blockTitle: '199 ₽ до 23:59 7 декабря по Москве',
    blockText: 'С 8 декабря месяц стоит 299 ₽. Оформите подписку до конца 7 декабря, и цена 199 ₽ сохранится, пока подписка действует без перерыва',
    hint: 'Закрепите цену до 23:59 7 декабря по Москве, с 8 декабря месяц стоит 299 ₽',
  },
  last: {
    strip: 'Успейте оформить за 199 ₽ в месяц сегодня до 23:59 по Москве. С завтрашнего дня месяц стоит 299 ₽',
    blockTitle: 'Сегодня последний день по 199 ₽',
    blockText: 'С завтрашнего дня месяц стоит 299 ₽. Оформите подписку сегодня до 23:59 по Москве, и цена 199 ₽ сохранится, пока подписка действует без перерыва',
    hint: 'Закрепите цену сегодня до 23:59 по Москве, с завтрашнего дня месяц стоит 299 ₽',
  },
}
