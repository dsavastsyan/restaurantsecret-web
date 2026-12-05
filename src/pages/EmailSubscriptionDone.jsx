import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PD_API_BASE } from '@/config/api'
import { toast } from '@/lib/toast'
import { payDoneToastContent } from '@/lib/payDoneToast'
import { trialChargeInfo } from '@/lib/trialCharge'

const MAX_ATTEMPTS = 6
const RETRY_MS = 2500
const CANCEL_PATH = '/account/subscription?cancel=1'

function readToken() {
  try { return window.sessionStorage.getItem('rsPayLinkToken') } catch { return null }
}

function forgetToken() {
  try { window.sessionStorage.removeItem('rsPayLinkToken') } catch { /* storage may be unavailable */ }
}

async function requestTrialStatus(token) {
  const response = await fetch(`${PD_API_BASE}/api/pay-link/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw new Error('status_failed')
  return response.json()
}

function showResult({ trial, info }) {
  const content = payDoneToastContent({ trial, info })
  const actions = content.cancel
    ? [{ label: 'Отменить автосписание', onClick: () => window.location.assign(CANCEL_PATH) }]
    : undefined
  toast[content.variant](content.message, {
    title: content.title,
    icon: content.variant === 'success' ? 'party' : 'spinner',
    actions,
    duration: content.cancel ? 15000 : 10000,
  })
}

// Идёт после ухода со страницы: тост появится уже на сайте, когда придёт дата первого списания.
async function reportTrial() {
  const token = readToken()
  if (!token) {
    showResult({ trial: true, info: null })
    return
  }
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      const body = await requestTrialStatus(token)
      const info = body.has_trial ? trialChargeInfo({ chargeAt: body.first_charge_at, amountRub: body.amount_rub }) : null
      if (info) {
        forgetToken()
        showResult({ trial: true, info })
        return
      }
    } catch { /* ЮKassa подтверждает не сразу, спросим ещё раз */ }
    await new Promise((resolve) => window.setTimeout(resolve, RETRY_MS))
  }
  forgetToken()
  showResult({ trial: true, info: null })
}

let started = false

// Отдельного экрана «после оплаты» нет: сразу ведём на главную, итог показывает тост.
export default function EmailSubscriptionDone() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isTrial = searchParams.get('trial') === '1'

  useEffect(() => {
    if (!started) {
      started = true
      if (isTrial) void reportTrial()
      else {
        forgetToken()
        showResult({ trial: false, info: null })
      }
    }
    navigate('/', { replace: true })
  }, [isTrial, navigate])

  return null
}
