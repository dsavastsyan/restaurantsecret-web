import { useState } from 'react'
import { createPortal } from 'react-dom'

import { postSuggest } from '@/lib/api'
import { errorCopyKey } from '@/lib/kbjuSubmission'
import { analytics } from '@/services/analytics'
import { useAuth } from '@/store/auth'

import copy from './copy.ru.json'
import KbjuModal from './KbjuModal'
import MenuSubmissionForm from './MenuSubmissionForm'

const TITLES = {
  ask: copy.outdated_question,
  accepted: copy.accepted_title,
  data: copy.data_title,
  done: copy.done_title,
}

// Кнопка «Обновить КБЖУ?» в шапке ресторана. «Да» отправляет жалобу «Меню устарело»
// и предлагает приложить данные, «Нет» сразу открывает отправку данных.
export default function UpdateKbjuModal({ restaurantName, restaurantSlug, onClose }) {
  const accessToken = useAuth((state) => state.accessToken)
  const [step, setStep] = useState('ask')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const reportOutdated = async () => {
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await postSuggest({ kind: 'menu_outdated', name: restaurantName }, accessToken || undefined)
      analytics.track('menu_outdated_submitted', { restaurant_slug: restaurantSlug })
      setStep('accepted')
    } catch (err) {
      console.error('Failed to submit outdated menu', err)
      setError(copy[errorCopyKey(err)])
    } finally {
      setSubmitting(false)
    }
  }

  const form = (
    <MenuSubmissionForm
      source="restaurant_hero"
      restaurant={{ name: restaurantName, slug: restaurantSlug }}
      onSkip={step === 'accepted' ? onClose : undefined}
      onDone={() => setStep('done')}
    />
  )

  return createPortal(
    <KbjuModal title={TITLES[step]} onClose={onClose}>
      {step === 'ask' && (
        <div className="kbju-form">
          <div className="kbju-answers">
            <button type="button" className="btn btn--primary" disabled={submitting} onClick={reportOutdated}>
              {submitting ? 'Отправляем…' : copy.yes}
            </button>
            <button type="button" className="btn btn--ghost" disabled={submitting} onClick={() => setStep('data')}>
              {copy.no}
            </button>
          </div>
          {error && (
            <p className="feedback-form__status feedback-form__status--error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {step === 'accepted' && (
        <>
          <p className="kbju-modal__text" role="status">{copy.accepted_text}</p>
          <p className="kbju-modal__text">{copy.accepted_attach}</p>
          {form}
        </>
      )}

      {step === 'data' && form}

      {step === 'done' && <p className="kbju-modal__text" role="status">{copy.done_text}</p>}
    </KbjuModal>,
    document.body,
  )
}
