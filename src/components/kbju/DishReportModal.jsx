import { useState } from 'react'

import { postSuggest } from '@/lib/api'
import { errorCopyKey } from '@/lib/kbjuSubmission'
import { analytics } from '@/services/analytics'
import { useAuth } from '@/store/auth'

import copy from './copy.ru.json'
import KbjuDone from './KbjuDone'
import KbjuModal from './KbjuModal'
import MenuSubmissionForm from './MenuSubmissionForm'

const REASONS = [
  { id: 'wrong_kbju', label: copy.reason_kbju },
  { id: 'missing_from_menu', label: copy.reason_gone },
  { id: 'other', label: copy.reason_other },
]

// Жалоба на блюдо: причина в одно касание, затем предложение прислать меню.
export default function DishReportModal({ dish, onClose }) {
  const accessToken = useAuth((state) => state.accessToken)
  // reason → sent → done
  const [step, setStep] = useState('reason')
  const [isOtherOpen, setIsOtherOpen] = useState(false)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const restaurantName = dish.restaurantName || 'Ресторан'

  const send = async (reason) => {
    if (submitting) return
    const details = { dish_id: dish.id, restaurant_slug: dish.restaurantSlug, reason }
    setError('')
    setSubmitting(true)
    try {
      await postSuggest(
        {
          kind: 'dish_outdated',
          reason,
          name: restaurantName,
          dish_name: dish.name,
          comment: reason === 'other' ? comment.trim() : undefined,
        },
        accessToken || undefined,
      )
      analytics.track('dish_feedback_submitted', details)
      setStep('sent')
    } catch (err) {
      console.error('Failed to submit dish report', err)
      analytics.track('dish_feedback_failed', { ...details, error_status: err?.status || 'request_failed' })
      setError(copy[errorCopyKey(err)])
    } finally {
      setSubmitting(false)
    }
  }

  const title = step === 'reason' ? copy.dish_sheet_title : step === 'sent' ? copy.sent_title : copy.add_title

  return (
    <KbjuModal title={title} onClose={onClose}>
      {step === 'reason' && (
        <div className="kbju-form">
          <div className="kbju-reasons">
            {REASONS.map((reason) => (
              <button
                key={reason.id}
                type="button"
                className={`kbju-reason${reason.id === 'other' && isOtherOpen ? ' is-on' : ''}`}
                aria-expanded={reason.id === 'other' ? isOtherOpen : undefined}
                disabled={submitting}
                onClick={() => {
                  if (reason.id === 'other') {
                    setIsOtherOpen(true)
                    return
                  }
                  send(reason.id)
                }}
              >
                {reason.label}
              </button>
            ))}
          </div>

          {isOtherOpen && (
            <form
              className="kbju-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (comment.trim()) send('other')
              }}
            >
              <textarea
                className="feedback-form__textarea kbju-form__comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder={copy.other_placeholder}
                aria-label={copy.other_placeholder}
                maxLength={2000}
                rows={3}
                autoFocus
              />
              <div className="kbju-form__actions">
                <button type="submit" className="btn btn--primary" disabled={submitting || !comment.trim()}>
                  {submitting ? 'Отправляем…' : copy.send}
                </button>
              </div>
            </form>
          )}

          {error && (
            <p className="feedback-form__status feedback-form__status--error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {step === 'sent' && (
        <>
          <p className="kbju-modal__text">{copy.sent_text}</p>
          <MenuSubmissionForm
            source="dish_report"
            restaurant={{ name: restaurantName, slug: dish.restaurantSlug }}
            dishName={dish.name}
            withComment={false}
            followUp
            onSkip={onClose}
            onDone={() => setStep('done')}
          />
        </>
      )}

      {step === 'done' && <KbjuDone title={copy.done_title} text={copy.done_text} />}
    </KbjuModal>
  )
}
