// Первое списание после пробного: дата («6 декабря») и сумма («299 ₽») для экранов после оплаты.
import { formatRub } from './subscriptionPrices.js'

export function formatChargeDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)
}

// Приводит данные подписки или ответа сервера к { date, amount } или null, если пробного с картой нет.
export function trialChargeInfo({ isTrial = true, chargeAt, amountRub } = {}) {
  if (!isTrial) return null
  const date = formatChargeDate(chargeAt)
  if (!date) return null
  const amount = Number(amountRub)
  return { date, amount: Number.isFinite(amount) && amount > 0 ? formatRub(amount) : '' }
}

// «Первое списание — 6 декабря, сумма — 299 ₽». Без суммы сумму не пишем.
export function trialChargeSentence({ date, amount }) {
  return amount ? `Первое списание — ${date}, сумма — ${amount}.` : `Первое списание — ${date}.`
}
