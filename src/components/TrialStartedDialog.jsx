import { useEffect, useRef, useState } from 'react'
import { closeTrialStarted, continueInAppUrl, restaurantSlugFromPath, subscribeTrialStarted, TRIAL_APP_LINK_TAG } from '@/lib/trialStarted'
import { PD_API_BASE } from '@/config/api.js'
import { visitorDevice } from '@/lib/appLinks.js'
import { analytics } from '@/services/analytics'
import './TrialStartedDialog.css'

export default function TrialStartedDialog() {
  const [state, setState] = useState(null)
  const [showApkHelp, setShowApkHelp] = useState(false)
  const cardRef = useRef(null)

  useEffect(() => subscribeTrialStarted((next) => {
    setShowApkHelp(false)
    setState(next)
  }), [])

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

  const stay = () => {
    analytics.track('trial_window_stay_clicked', props)
    closeTrialStarted()
  }
  const toApp = () => {
    analytics.track('trial_window_app_clicked', props)
    // Закрываем после перехода: если убрать ссылку прямо в обработчике, браузер может по ней не пойти.
    window.setTimeout(closeTrialStarted, 0)
  }
  const device = visitorDevice()

  // Телефон: компактная шторка «Удобнее в приложении». iPhone уходит сразу в App Store, Android сначала
  // видит, как установить APK.
  if (device !== 'desktop') {
    return (
      <div className="rs-entry__backdrop" onClick={closeTrialStarted}>
        <div ref={cardRef} tabIndex={-1} className="rs-entry__sheet" role="dialog" aria-modal="true" aria-labelledby="rs-app-title" onClick={(event) => event.stopPropagation()}>
          <span className="rs-entry__grab" aria-hidden="true" />
          <button type="button" className="rs-entry__close" onClick={closeTrialStarted} aria-label="Закрыть">×</button>
          <div className="rs-entry__head">
            <img className="rs-entry__logo" src="/assets/anyeat-icon-120.png" width="32" height="32" alt="" />
            <h2 className="rs-entry__title" id="rs-app-title">
              {showApkHelp ? 'Как установить на Android' : 'Удобнее в приложении AnyEat'}
            </h2>
          </div>
          {showApkHelp ? (
            <>
              <ol className="rs-entry__steps">
                <li>Скачайте файл и откройте его из уведомления или раздела «Загрузки»</li>
                <li>Если телефон спросит, разрешите установку из этого источника: это обычный шаг для приложений вне магазина</li>
                <li>Нажмите «Установить» и откройте AnyEat</li>
              </ol>
              <a className="rs-entry__primary" href={`${PD_API_BASE}/go/${TRIAL_APP_LINK_TAG}`} onClick={toApp}>Скачать APK</a>
            </>
          ) : (
            <>
              <p className="rs-entry__text">Все рестораны, подбор рациона, дневник, сканер, ввод по фразе или фото и многое&nbsp;другое</p>
              {device === 'android' ? (
                <button type="button" className="rs-entry__primary" onClick={() => setShowApkHelp(true)}>Продолжить в приложении</button>
              ) : (
                <a className="rs-entry__primary" href={continueInAppUrl(state.returnTo)} onClick={toApp}>Продолжить в приложении</a>
              )}
              <button type="button" className="rs-entry__stay" onClick={stay}>Остаться на сайте</button>
            </>
          )}
        </div>
      </div>
    )
  }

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
