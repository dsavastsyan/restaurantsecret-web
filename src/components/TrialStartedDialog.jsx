import { useEffect, useRef, useState } from 'react'
import { closeTrialStarted, continueInAppUrl, restaurantSlugFromPath, subscribeTrialStarted } from '@/lib/trialStarted'
import { analytics } from '@/services/analytics'
import './TrialStartedDialog.css'

export default function TrialStartedDialog() {
  const [state, setState] = useState(null)
  const cardRef = useRef(null)

  useEffect(() => subscribeTrialStarted(setState), [])

  useEffect(() => {
    if (!state) return undefined
    // Фокус на окно, а не на кнопку: иначе у зелёной кнопки сразу рисуется рамка фокуса.
    cardRef.current?.focus({ preventScroll: true })
    const onKey = (event) => {
      if (event.key === 'Escape') closeTrialStarted()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [state])

  if (!state) return null

  const props = { restaurant: restaurantSlugFromPath(state.returnTo) }

  return (
    <div className="trial-started" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTrialStarted() }}>
      <section ref={cardRef} tabIndex={-1} className="trial-started__card" role="dialog" aria-modal="true" aria-labelledby="trial-started-title" aria-describedby="trial-started-text">
        <h2 className="trial-started__title" id="trial-started-title">Бесплатный пробный период начался</h2>
        <p className="trial-started__text" id="trial-started-text">Управлять подпиской вы можете в личном кабинете</p>
        <div className="trial-started__actions">
          <button
            type="button"
            className="trial-started__button trial-started__button--stay"
            onClick={() => {
              analytics.track('trial_window_stay_clicked', props)
              closeTrialStarted()
            }}
          >
            Остаться на сайте
          </button>
          <a
            className="trial-started__button trial-started__button--app"
            href={continueInAppUrl(state.returnTo)}
            onClick={() => {
              analytics.track('trial_window_app_clicked', props)
              // Закрываем после перехода: если убрать ссылку прямо в обработчике, браузер может по ней не пойти.
              window.setTimeout(closeTrialStarted, 0)
            }}
          >
            Продолжить в приложении
          </a>
        </div>
      </section>
    </div>
  )
}
