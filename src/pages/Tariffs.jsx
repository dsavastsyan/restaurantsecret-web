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
import { FALLBACK_ANNUAL_PRICE_RUB, formatRub, trialFreeLabel } from '@/lib/subscriptionPrices'
import { APP_STORE_URL, RUSTORE_URL, trackAnyEatStoreClick } from '@/components/AnyEatLaunchModal'
import './tariffs-calm.css'
import { useGiftSales } from '@/lib/gifts'
import kbjuCopy from '@/components/kbju/copy.ru.json'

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
          <h1 className="tariffs-title" id="tariffs-title">Выберите тариф</h1>

          <article className="tf-plan" aria-label="Премиум">
            <div className={`tf-seg${period === 'month' ? ' is-month' : ''}`} role="group" aria-label="Период оплаты">
              <i aria-hidden="true" />
              <button type="button" aria-pressed={period === 'year'} onClick={() => setPeriod('year')}>Год</button>
              <button type="button" aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>Месяц</button>
            </div>

            <div className="tf-price" aria-live="polite">
              {period === 'year' ? (
                <>
                  <div><strong>{formatRub(annualPrice)}</strong> в год</div>
                  <small>{formatRub(annualPrice / 12)} в месяц{saving ? `, выгоднее на ${saving}%` : ''}</small>
                </>
              ) : prices ? (
                <>
                  <div><strong>{formatRub(prices.monthly)}</strong> в месяц</div>
                  <small>Отменить можно в любой момент</small>
                </>
              ) : (
                <small>Месячная цена показывается при оформлении</small>
              )}
            </div>

            <PriceDeadlineBlock />

            <ul className="tf-list" aria-label="Возможности тарифа Премиум">
              {proFeatures.map((feature) => <li key={feature}>{feature}</li>)}
            </ul>

            <div className="tf-app">
              <b>Скачайте приложение, чтобы открыть все возможности</b>
              <div>
                <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAnyEatStoreClick('appstore', 'tariffs')}>App Store</a>
                <a href={RUSTORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAnyEatStoreClick('rustore', 'tariffs')}>Android</a>
              </div>
            </div>

            <Link className="tf-cta" to={proTo} state={proState} onClick={handleProClick}>
              Попробовать Премиум
            </Link>
            <p className="tf-fine">
              {trial && showTrialAction ? `${trial}, потом автоматическое списание.` : 'Автоматическое списание.'} Отменить можно в любой момент
            </p>
          </article>

          <div className="tf-row">
            <div><b>Бесплатно</b><span>3 блюда без регистрации</span></div>
            <Link to="/">Начать</Link>
          </div>
          {giftSales && <div className="tf-row"><div><b>Подписка в подарок</b><span>Открытка с кодом сразу после оплаты</span></div><Link to="/gift">Подарить</Link></div>}
        </section>
      </main>

      <Footer />
    </div>
  )
}
