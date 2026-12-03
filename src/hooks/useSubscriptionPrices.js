import { useEffect, useState } from 'react'
import { PD_API_BASE } from '@/config/api'
import { fetchSubscriptionPrices } from '@/lib/subscriptionPrices'

// Возвращает { monthly, annual } или null, пока цены грузятся или ручка не ответила.
export function useSubscriptionPrices() {
  const [prices, setPrices] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchSubscriptionPrices(PD_API_BASE).then((value) => {
      if (!cancelled) setPrices(value)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return prices
}
