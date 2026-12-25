// Карточка подписки на главном экране кабинета: что написать в каждом состоянии.
// Данные — ответ GET /api/subscriptions/status (те же поля, что читает Subscription.tsx).
import { storeSubscriptionSource } from './subscribeFlow.js'

const STORE_NAMES = { apple: 'App Store', app_store: 'App Store', google: 'Google Play', google_play: 'Google Play' }

function formatDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const rub = (value) => `${Math.round(value).toLocaleString('ru-RU')} ₽`

export function cabinetCard(data, { trialLabel = '', now = new Date() } = {}) {
  if (!data || data.ok === false) {
    return { tone: 'off', title: 'Моя подписка', note: 'Не удалось загрузить статус, откройте, чтобы повторить' }
  }
  const store = storeSubscriptionSource(data)
  if (store) {
    const until = formatDate(data.entitlement?.expires_at)
    const name = STORE_NAMES[store] || 'магазине приложений'
    return { tone: 'active', title: 'Подписка Premium активна', note: `Оформлена в ${name}${until ? `, до ${until}` : ''}` }
  }

  const status = String(data.status || 'none').trim().toLowerCase()
  const expired = Boolean(data.expires_at) && new Date(data.expires_at) < now

  if (data.payment_retry_scheduled && data.can_cancel && (status === 'expired' || expired)) {
    return { tone: 'warn', title: 'Оплата не прошла', note: 'Проверьте карту, чтобы подписка продлилась' }
  }
  if ((status === 'active' || status === 'canceled') && !expired) {
    const until = formatDate(data.expires_at)
    const next = formatDate(data.next_charge_at)
    const title = 'Подписка Premium активна'
    if (data.canceled_at || !data.auto_renewal_enabled) {
      return { tone: 'active', title, note: until ? `Доступ до ${until}` : 'Без автопродления' }
    }
    const price = Number(data.price_rub)
    const amount = price > 0 ? `, ${rub(price)}` : ''
    const label = data.is_trial ? 'Первое списание' : 'Следующее списание'
    const date = next || until
    return { tone: 'active', title, note: date ? `${label} ${date}${amount}` : 'Автопродление включено' }
  }
  if (status === 'none') {
    return {
      tone: 'off',
      title: trialLabel ? `Попробуйте ${trialLabel} бесплатно` : 'Оформите подписку Premium',
      note: 'Подписка Premium не оформлена',
    }
  }
  return { tone: 'off', title: 'Подписка Premium закончилась', note: 'Выберите тариф, чтобы продлить' }
}
