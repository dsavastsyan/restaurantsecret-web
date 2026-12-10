import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { analytics } from '@/services/analytics'
import { siteAppLink, visitorDevice } from '@/lib/appLinks.js'

/**
 * Блок «Добавляйте блюда … в дневник питания» после трёх блюд.
 * Отрисован дважды (сетка для компьютера и для телефона), виден только один,
 * поэтому `seen` общий на обе копии: событие показа пишется раз за просмотр страницы.
 */
export default function AppMenuBlock({ slug, restaurantName, subscribed, seen }) {
  const cardRef = useRef(null)
  const buttonRef = useRef(null)
  const measureRef = useRef(null)
  // Название не помещается в кнопку одной строкой: заголовок и кнопка без названия.
  const [tooLong, setTooLong] = useState(false)
  const name = restaurantName && !tooLong ? restaurantName : ''

  useLayoutEffect(() => {
    const button = buttonRef.current
    const measure = measureRef.current
    if (!button || !measure) return undefined
    const check = () => {
      // У скрытой копии ширина нулевая: мерить нечего.
      if (button.clientWidth) setTooLong(measure.offsetWidth > button.clientWidth - 24)
    }
    check()
    window.addEventListener('resize', check)
    document.fonts?.ready?.then(check)
    return () => window.removeEventListener('resize', check)
  }, [restaurantName])

  const props = () => ({ slug, subscribed, platform: visitorDevice() })

  useEffect(() => {
    const card = cardRef.current
    if (!card || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.intersectionRatio >= 0.5)) return
      if (seen.current === slug) return
      seen.current = slug
      analytics.track('anyeat_menu_block_viewed', props())
    }, { threshold: 0.5 })
    observer.observe(card)
    return () => observer.disconnect()
  }, [slug, subscribed, seen])

  return (
    <div className="rsm2-appblock" ref={cardRef}>
      <small className="rsm2-appblock__label">AnyEat от RestaurantSecret</small>
      <h3 className="rsm2-appblock__title">
        {name ? `Добавляйте блюда ${name} в дневник питания` : 'Добавляйте блюда в дневник питания'}
      </h3>
      <p className="rsm2-appblock__text">Собирайте в одном дневнике всё, что едите дома и в ресторанах</p>
      {subscribed && <p className="rsm2-appblock__sub">Ваша подписка действует и в приложении AnyEat</p>}
      <a
        className="rsm2-appblock__button"
        ref={buttonRef}
        href={siteAppLink(slug)}
        onClick={() => analytics.track('anyeat_menu_block_clicked', props())}
      >
        {name ? `Открыть ${name} в AnyEat` : 'Открыть в AnyEat'}
      </a>
      <span className="rsm2-appblock__measure" ref={measureRef} aria-hidden="true">
        {restaurantName ? `Открыть ${restaurantName} в AnyEat` : ''}
      </span>
    </div>
  )
}
