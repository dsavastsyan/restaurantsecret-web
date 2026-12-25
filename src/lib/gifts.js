import { useEffect, useState } from 'react'
import { PD_API_BASE } from '@/config/api'

// Продажу подарка открывает сервер (флаг gift_subscription). Пока он выключен или не отвечает,
// ссылок на подарок и формы покупки на сайте нет.
let salesPromise

export function loadGiftSales(fetchImplementation = fetch) {
  return fetchImplementation(`${PD_API_BASE}/api/gifts/config`)
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => body?.enabled === true)
    .catch(() => false)
}

/** null, пока ответ не пришёл; дальше true или false. */
export function useGiftSales() {
  const [enabled, setEnabled] = useState(null)
  useEffect(() => {
    let live = true
    salesPromise ||= loadGiftSales()
    salesPromise.then((value) => { if (live) setEnabled(value) })
    return () => { live = false }
  }, [])
  return enabled
}
