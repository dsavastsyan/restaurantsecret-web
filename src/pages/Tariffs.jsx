import AnyEatLogo from '../components/AnyEatLogo.jsx'
import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import Footer from '@/components/Footer'
import HomeIcon from '@/components/HomeIcon'
import GuestEntryButton from '@/components/GuestEntryButton'
import PublicAccountLink from '@/components/PublicAccountLink'
import { analytics } from '@/services/analytics'
import { readIsReturningUser, useAuth } from '@/store/auth'
import { useSubscriptionStore } from '@/store/subscription'
import { useMeta } from '@/lib/useMeta'
import { getSubscriptionCheckoutLink } from '@/lib/subscriptionCta'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { PriceDeadlineBlock } from '@/components/PriceDeadline'
import { FALLBACK_ANNUAL_PRICE_RUB, annualSavingRub, formatRub, trialFreeLabel } from '@/lib/subscriptionPrices'
import { APP_STORE_URL, RUSTORE_URL, trackAnyEatStoreClick } from '@/components/AnyEatLaunchModal'
import './tariffs-calm.css'
import { useGiftSales } from '@/lib/gifts'
import kbjuCopy from '@/components/kbju/copy.ru.json'

// Картинка «оформили на сайте - открылось в приложении», как на anyeat.ru.
function SyncAnimation({ price }) {
  return (
    <div className="tfx-sync" aria-hidden="true">
      <div className="tfx-sync__col">
        <div className="tfx-sync__web">
          <div className="tfx-sync__bar"><i /><i /><i /></div>
          <div className="tfx-sync__price">{price}</div>
          <div className="tfx-sync__pay">Оформить</div>
          <div className="tfx-sync__ok"><b>✓</b>Готово</div>
        </div>
        Оформили подписку на сайте
      </div>
      <div className="tfx-sync__wire"><i /></div>
      <div className="tfx-sync__col">
        <div className="tfx-sync__app">
          <div className="tfx-sync__row" /><div className="tfx-sync__row" /><div className="tfx-sync__row" /><div className="tfx-sync__row" />
          <div className="tfx-sync__lock">
            <svg viewBox="0 0 24 24" fill="none" stroke="#2B1D18" strokeWidth="1.8"><rect x="5" y="10" width="14" height="10" rx="3" /><path d="M8 10V8a4 4 0 0 1 8 0v2" /></svg>
          </div>
        </div>
        Подписка уже доступна в приложении
      </div>
    </div>
  )
}

const proFeatures = [
  'Все рестораны с КБЖУ',
  'Дневник питания, сканер продуктов',
  'Подбор рациона по Вашим предпочтениям',
  'Ввод продуктов по фразе или фото',
  'Рецепты',
]

export default function Tariffs() {
  const giftSales = useGiftSales()
  useMeta({
    title: 'Подписка и тарифы — AnyEat',
    description: 'Бесплатный и премиум доступ к КБЖУ всех ресторанов Москвы. Есть бесплатный пробный период.',
    canonical: 'https://restaurantsecret.ru/tariffs/',
  })

  const prices = useSubscriptionPrices()
  const annualPrice = prices?.annual ?? FALLBACK_ANNUAL_PRICE_RUB
  const [period, setPeriod] = useState('year')
  const monthlyFull = prices?.monthly ? prices.monthly * 12 : null
  const saving = monthlyFull && monthlyFull > annualPrice ? Math.round((1 - annualPrice / monthlyFull) * 100) : null
  const savingRub = annualSavingRub(prices)
  const trial = trialFreeLabel(prices, '')
  const location = useLocation()
  const accessToken = useAuth((state) => state.accessToken)
  const { showAccountAction, isSubscriptionStatusLoaded } = useSubscriptionStore((state) => ({
    showAccountAction: state.hasActiveSub || state.hasSubscriptionHistory,
    isSubscriptionStatusLoaded: state.isStatusLoaded,
  }))
  const isReturningUser = !accessToken && readIsReturningUser()
  const showTrialAction = !accessToken || (isSubscriptionStatusLoaded && !showAccountAction)
  const proTo = accessToken ? '/account/subscription' : '/login'
  const proState = accessToken ? undefined : { from: '/account/subscription', returnTo: location.pathname + location.search }
  const subscriptionCheckoutLink = getSubscriptionCheckoutLink(accessToken, location.pathname + location.search)

  const handleProClick = () => {
    analytics.track('cta_clicked', { location: 'tariffs', text: accessToken ? 'Попробовать Премиум' : 'Попробовать бесплатно' })
  }

  const handleTrialClick = () => {
    analytics.track('cta_clicked', { location: 'nav', text: isReturningUser ? 'Войти' : 'Попробовать бесплатно' })
  }

  return (
    <div className="tariffs-page">
      <header className="tariffs-nav">
        <div className="tariffs-nav__left">
          <Link to="/" className="tariffs-nav__brand-link" aria-label="AnyEat">
            <AnyEatLogo />
          </Link>
        </div>

        <nav className="tariffs-nav__center" aria-label="Разделы">
          <a href="https://anyeat.ru/">Приложение</a>
          <Link to="/catalog/">Все рестораны</Link>
          <Link to="/suggest-kbju">{kbjuCopy.nav}</Link>
          <a href="https://t.me/RestSecretSupport_bot" target="_blank" rel="noopener noreferrer">Поддержка</a>
        </nav>

        <div className="tariffs-nav__right">
          {accessToken && showAccountAction ? (
            <PublicAccountLink className="tariffs-nav__cta" />
          ) : (
            <>
              {/* Вошедшему без подписки вход в кабинет нужен всегда, рядом с пробным периодом */}
              {accessToken && <PublicAccountLink className="tariffs-nav__login-link rs-hide-mobile" />}
              {accessToken && <PublicAccountLink className="tariffs-nav__cta rs-show-mobile" />}
              {!accessToken && !isReturningUser && (
                <Link
                  to="/login"
                  state={{ from: location.pathname + location.search }}
                  className="tariffs-nav__login-link"
                >
                  Войти
                </Link>
              )}
              {!accessToken && !isReturningUser && <GuestEntryButton className="tariffs-nav__cta rs-show-mobile" />}
              {showTrialAction && (
                <Link
                  to={isReturningUser ? '/login' : subscriptionCheckoutLink.to}
                  state={isReturningUser ? { from: location.pathname + location.search } : subscriptionCheckoutLink.state}
                  className={isReturningUser ? "tariffs-nav__cta" : "tariffs-nav__cta rs-hide-mobile"}
                  onClick={handleTrialClick}
                >
                  {isReturningUser ? 'Войти' : 'Попробовать бесплатно'}
                </Link>
              )}
            </>
          )}
        </div>
      </header>

      <main className="tariffs-main">
        <section className="tariffs-hero" aria-labelledby="tariffs-title">
          <div className="tfx">
            <div>
              <h1 id="tariffs-title">Одна подписка для сайта и приложения</h1>
              <p>Оформите подписку один раз и пользуйтесь ею на сайте, iPhone и Android под одним аккаунтом</p>
              <SyncAnimation price={formatRub(annualPrice)} />
            </div>

            <article className="tfx-plan" aria-label="Премиум">
              <fieldset className="tfx-plan__switch">
                <legend>Срок подписки</legend>
                {[['month', 'Месяц'], ['year', 'Год']].map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name="term" value={value} checked={period === value} onChange={() => setPeriod(value)} />
                    <span>{label}{value === 'year' && saving ? <b>-{saving}%</b> : null}</span>
                  </label>
                ))}
              </fieldset>

              <div className="tfx-plan__prices">
                <div className="tfx-plan__price tfx-plan__price--month">
                  {prices ? (
                    <>
                      <p><strong>{formatRub(prices.monthly)}</strong> в месяц</p>
                      <small>За год выйдет {formatRub(prices.monthly * 12)}</small>
                    </>
                  ) : (
                    <small>Месячная цена показывается при оформлении</small>
                  )}
                </div>
                <div className="tfx-plan__price tfx-plan__price--year">
                  <p><strong>{formatRub(annualPrice)}</strong> в год</p>
                  <small>Это {formatRub(annualPrice / 12)} в месяц{prices ? ` вместо ${formatRub(prices.monthly)}` : ''}</small>
                  {savingRub ? <em>Вы экономите {formatRub(savingRub)} в год</em> : null}
                </div>
              </div>

              <PriceDeadlineBlock />

              <h3>Всё, что входит в подписку</h3>
              <ul>{proFeatures.map((feature) => <li key={feature}>{feature}</li>)}</ul>

              <Link className="tfx-plan__cta" to={proTo} state={proState} onClick={handleProClick}>
                {showAccountAction ? 'Управлять подпиской' : 'Оформить подписку'}
              </Link>
              <p>
                {trial && showTrialAction
                  ? `${trial}, затем оплата списывается автоматически, отменить подписку можно в любой момент`
                  : 'Оплата списывается автоматически, отменить подписку можно в любой момент'}
              </p>
              <p className="tfx-plan__hint">
                Уже оформили подписку на сайте? Войдите в приложение с той же почтой:{' '}
                <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAnyEatStoreClick('appstore', 'tariffs')}>App Store</a>
                {' · '}
                <a href={RUSTORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAnyEatStoreClick('rustore', 'tariffs')}>Android</a>
              </p>
            </article>
          </div>

          <div className="tfx-row">
            <div><b>Бесплатно</b><span>Просмотр 3 блюд без регистрации</span></div>
            <Link to="/">Начать</Link>
          </div>
          {giftSales && <div className="tfx-row"><div><b>Подписка в подарок</b><span>Открытка с кодом сразу после оплаты</span></div><Link to="/gift">Подарить</Link></div>}
        </section>
      </main>

      <Footer />
    </div>
  )
}
