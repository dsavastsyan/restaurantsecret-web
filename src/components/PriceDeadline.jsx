import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePriceDeadline } from '@/hooks/usePriceDeadline'
import { PRICE_COPY, timerParts } from '@/lib/priceDeadline'
import './PriceDeadline.css'

const DISMISS_KEY = 'rs_price_strip_dismissed'

function readDismissed() {
  try { return window.sessionStorage.getItem(DISMISS_KEY) === '1' } catch { return false }
}

export function PriceTimer({ state, large = false }) {
  const parts = timerParts(state)
  return (
    <span
      className={`rs-price-timer${large ? ' rs-price-timer--lg' : ''}`}
      role="timer"
      aria-label={parts.map((part) => `${part.value} ${part.label}`).join(' ')}
    >
      {parts.map((part) => (
        <span className="rs-price-timer__cell" key={part.label} aria-hidden="true">
          {part.value}
          <small>{part.label}</small>
        </span>
      ))}
    </span>
  )
}

// Полоса вверху страниц. Закрывается до конца сессии.
export function PriceDeadlineStrip() {
  const state = usePriceDeadline()
  const [dismissed, setDismissed] = useState(readDismissed)
  if (!state.visible || dismissed) return null
  const copy = PRICE_COPY[state.phase]
  const handleClose = () => {
    try { window.sessionStorage.setItem(DISMISS_KEY, '1') } catch { /* storage can be disabled */ }
    setDismissed(true)
  }
  return (
    <div className={`rs-price-strip${state.phase === 'last' ? ' is-last' : ''}`} role="note">
      <span className="rs-price-strip__text">
        <b>{copy.title}</b> {copy.stripText}
      </span>
      <PriceTimer state={state} />
      <Link className="rs-price-strip__link" to="/tariffs">Выбрать тариф</Link>
      <button type="button" className="rs-price-strip__close" onClick={handleClose} aria-label="Закрыть">×</button>
    </div>
  )
}

// Блок в карточке месяца на странице тарифов. Закрыть нельзя.
export function PriceDeadlineBlock() {
  const state = usePriceDeadline()
  if (!state.visible) return null
  const copy = PRICE_COPY[state.phase]
  return (
    <div className={`rs-price-deal${state.phase === 'last' ? ' is-last' : ''}`}>
      <div className="rs-price-deal__title">{copy.blockTitle}</div>
      <PriceTimer state={state} large />
      <p className="rs-price-deal__text">{copy.blockText}</p>
    </div>
  )
}

// Строка без таймера в окне оформления и на экране оплаты.
export function PriceDeadlineLine() {
  const state = usePriceDeadline()
  if (!state.visible) return null
  const copy = PRICE_COPY[state.phase]
  return (
    <div className={`rs-price-line${state.phase === 'last' ? ' is-last' : ''}`}>
      <b>199 ₽</b>
      <span>{copy.line}</span>
    </div>
  )
}
