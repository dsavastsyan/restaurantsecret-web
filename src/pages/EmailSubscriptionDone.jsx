import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PD_API_BASE } from '@/config/api'
import { trialChargeInfo, trialChargeSentence } from '@/lib/trialCharge'
import logo from '@/assets/anyeat/email-header.png'
import './EmailSubscriptionCheckout.css'

const MAX_ATTEMPTS = 6
const RETRY_MS = 2500

function readToken() {
  try { return window.sessionStorage.getItem('rsPayLinkToken') } catch { return null }
}

function forgetToken() {
  try { window.sessionStorage.removeItem('rsPayLinkToken') } catch { /* storage may be unavailable */ }
}

async function requestTrialStatus(token, signal) {
  const response = await fetch(`${PD_API_BASE}/api/pay-link/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal,
  })
  if (!response.ok) throw new Error('status_failed')
  return response.json()
}

export default function EmailSubscriptionDone() {
  const [searchParams] = useSearchParams()
  const isTrial = searchParams.get('trial') === '1'
  // loading: ждём подтверждения оплаты; ready: есть дата; unknown: дату получить не удалось
  const [trial, setTrial] = useState({ state: isTrial ? 'loading' : 'none' })

  useEffect(() => {
    if (!isTrial) {
      forgetToken()
      return undefined
    }
    const token = readToken()
    if (!token) {
      setTrial({ state: 'unknown' })
      return undefined
    }
    const controller = new AbortController()
    let timer = null
    // Подтверждение от ЮKassa приходит не мгновенно: спрашиваем несколько раз.
    const poll = async (attempt) => {
      try {
        const body = await requestTrialStatus(token, controller.signal)
        const info = body.has_trial
          ? trialChargeInfo({ chargeAt: body.first_charge_at, amountRub: body.amount_rub })
          : null
        if (info) {
          setTrial({ state: 'ready', info })
          forgetToken()
          return
        }
      } catch (error) {
        if (controller.signal.aborted) return
      }
      if (attempt + 1 >= MAX_ATTEMPTS) {
        setTrial({ state: 'unknown' })
        forgetToken()
        return
      }
      timer = window.setTimeout(() => poll(attempt + 1), RETRY_MS)
    }
    poll(0)
    return () => {
      controller.abort()
      if (timer) window.clearTimeout(timer)
    }
  }, [isTrial])

  return (
    <div className="email-checkout">
      <main className="email-checkout__surface">
        <img className="email-checkout__logo" src={logo} alt="AnyEat" />
        {trial.state === 'ready' ? (
          <section className="email-checkout__state" role="status">
            <h1>Пробный период оформлен</h1>
            <p>{trialChargeSentence(trial.info)} Оно произойдёт в конце бесплатного пробного периода. Отменить его можно до {trial.info.date}.</p>
            <p>
              Чтобы отключить автосписание, войди в личный кабинет и нажми «Отменить автосписание».{' '}
              <Link to="/account/subscription?cancel=1">Отменить автосписание</Link>
            </p>
            <p>Вернись в AnyEat на iPhone — доступ появится в приложении в том же аккаунте.</p>
          </section>
        ) : (
          <section className="email-checkout__state" role="status">
            <h1>Проверяем оплату</h1>
            <p>Вернись в AnyEat на iPhone. Когда ЮKassa подтвердит платёж или привязку карты, доступ появится в приложении для того же аккаунта.</p>
            {trial.state === 'unknown' && (
              <p>
                Бесплатный пробный период оформлен. Чтобы отключить первое списание, войди в личный кабинет и нажми «Отменить автосписание».{' '}
                <Link to="/account/subscription?cancel=1">Отменить автосписание</Link>
              </p>
            )}
            <p>Если доступ не появился через несколько минут, напиши в поддержку.</p>
            <a href="mailto:support@restaurantsecret.ru">Написать в поддержку</a>
          </section>
        )}
      </main>
    </div>
  )
}
