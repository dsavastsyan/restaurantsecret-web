import { useEffect, useState } from 'react'
import { useAuth } from '@/store/auth'
import { useSubscriptionStore } from '@/store/subscription'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { computeCountdown, resolveDeadlineMs } from '@/lib/priceDeadline'

const TICK_MS = 15 * 1000
const NEW_MONTHLY_PRICE_RUB = 299

function readDeadline() {
  if (typeof window === 'undefined') return resolveDeadlineMs()
  let storage = null
  try { storage = window.sessionStorage } catch { /* storage can be disabled */ }
  return resolveDeadlineMs({ search: window.location.search, hostname: window.location.hostname, storage })
}

// Состояние предупреждения о смене цены: { visible, phase, days, hours, minutes }.
// Показываем всем без активной подписки, пока не вышел срок и сервер ещё не отдаёт 299 ₽.
// Подписчикам не показываем: цена для них не меняется, а «цена растёт» может вызвать отмены.
export function usePriceDeadline() {
  const [{ deadlineMs, preview }] = useState(readDeadline)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const prices = useSubscriptionPrices()
  const token = useAuth((state) => state.accessToken)
  const hasActiveSub = useSubscriptionStore((state) => state.hasActiveSub)
  const isStatusLoaded = useSubscriptionStore((state) => state.isStatusLoaded)

  const countdown = computeCountdown(nowMs, deadlineMs)

  useEffect(() => {
    if (countdown.phase === 'ended') return undefined
    const id = window.setInterval(() => setNowMs(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [countdown.phase])

  const statusReady = !token || isStatusLoaded
  const serverAlready299 = !preview && Boolean(prices) && prices.monthly >= NEW_MONTHLY_PRICE_RUB
  const visible = countdown.phase !== 'ended' && statusReady && !(token && hasActiveSub) && !serverAlready299

  return { visible, ...countdown }
}
