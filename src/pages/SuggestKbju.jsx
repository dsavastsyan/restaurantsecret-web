import { useState } from 'react'

import copy from '@/components/kbju/copy.ru.json'
import ExistingRestaurantHint from '@/components/kbju/ExistingRestaurantHint'
import KbjuDone from '@/components/kbju/KbjuDone'
import MenuSubmissionForm from '@/components/kbju/MenuSubmissionForm'
import PdnConsent, { usePdnConsent } from '@/components/kbju/PdnConsent'
import PrivacyNote from '@/components/kbju/PrivacyNote'
import { postSuggest } from '@/lib/api'
import { errorCopyKey } from '@/lib/kbjuSubmission'
import { useMeta } from '@/lib/useMeta'
import { analytics } from '@/services/analytics'
import { useAuth } from '@/store/auth'
import '@/components/kbju/kbju.css'

const CARDS = [
  { id: 'request', title: copy.card_request_title, text: copy.card_request_text },
  { id: 'add', title: copy.card_add_title, text: copy.card_add_text },
  { id: 'partner', title: copy.card_partner_title, text: copy.card_partner_text },
]

export default function SuggestKbju() {
  useMeta({
    title: `${copy.page_title} — AnyEat`,
    description: copy.page_lead,
    canonical: 'https://restaurantsecret.ru/suggest-kbju/',
  })

  const [selected, setSelected] = useState(null)
  const [done, setDone] = useState(false)

  const toggle = (id) => {
    setDone(false)
    setSelected((current) => (current === id ? null : id))
    if (selected !== id) analytics.track('kbju_suggest_card_opened', { card: id })
  }

  return (
    <div className="kbju-page">
      <header className="feedback-hero kbju-page__hero">
        <h1 className="feedback-hero__title">{copy.page_title}</h1>
      </header>

      <div className="kbju-page__cards">
        {CARDS.map((card) => {
          const isOpen = selected === card.id
          return (
            <section key={card.id} className={`kbju-card${isOpen ? ' is-open' : ''}`}>
              <button
                type="button"
                className="kbju-card__head"
                aria-expanded={isOpen}
                onClick={() => toggle(card.id)}
              >
                <span className="kbju-card__heading">
                  <span className="kbju-card__title">{card.title}</span>
                  <span className="kbju-card__text">{card.text}</span>
                </span>
                <span className="kbju-card__caret" aria-hidden="true">{isOpen ? '−' : '+'}</span>
              </button>

              {isOpen && (
                <div className="kbju-card__body">
                  {card.id === 'request' && (done
                    ? <KbjuDone title={copy.request_done} />
                    : <RequestForm onDone={() => setDone(true)} />)}
                  {card.id === 'add' && (done
                    ? <KbjuDone title={copy.done_title} text={copy.done_text} />
                    : <MenuSubmissionForm source="suggest_page" onDone={() => setDone(true)} />)}
                  {card.id === 'partner' && (done
                    ? <KbjuDone title={copy.partner_done} />
                    : <PartnerForm onDone={() => setDone(true)} />)}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function RequestForm({ onDone }) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [email, setEmail] = useState('')
  const consent = usePdnConsent(email)
  const { submit, submitting, error } = useSuggestSubmit('request', onDone, consent)

  return (
    <form
      className="kbju-form"
      onSubmit={(event) => {
        event.preventDefault()
        submit({
          kind: 'restaurant',
          name: name.trim(),
          city: city.trim() || null,
          email: email.trim() || null,
        })
      }}
    >
      <Field label={copy.field_restaurant} value={name} onChange={setName} minLength={2} maxLength={200} required />
      <ExistingRestaurantHint name={name} city={city} source="suggest_page" />
      <Field label={copy.field_city} value={city} onChange={setCity} minLength={2} maxLength={100} autoComplete="address-level2" />
      <Field label={copy.field_email_optional} value={email} onChange={setEmail} type="email" maxLength={255} autoComplete="email" />
      <PdnConsent consent={consent} />
      <PrivacyNote />
      <SubmitRow submitting={submitting} error={error} blocked={consent.blocked} />
    </form>
  )
}

function PartnerForm({ onDone }) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [contactName, setContactName] = useState('')
  const [contact, setContact] = useState('')
  const consent = usePdnConsent(contact)
  const { submit, submitting, error } = useSuggestSubmit('partner', onDone, consent)

  return (
    <form
      className="kbju-form"
      onSubmit={(event) => {
        event.preventDefault()
        const trimmedContact = contact.trim()
        submit({
          kind: 'partner',
          name: name.trim(),
          city: city.trim() || null,
          comment: `${contactName.trim()}, ${trimmedContact}`,
          email: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(trimmedContact) ? trimmedContact : null,
        })
      }}
    >
      <Field label={copy.field_restaurant} value={name} onChange={setName} minLength={2} maxLength={200} required />
      <Field label={copy.field_city} value={city} onChange={setCity} minLength={2} maxLength={100} autoComplete="address-level2" />
      <Field label={copy.field_contact_name} value={contactName} onChange={setContactName} maxLength={200} autoComplete="name" required />
      <Field label={copy.field_contact} value={contact} onChange={setContact} minLength={5} maxLength={255} required />
      <PdnConsent consent={consent} />
      <PrivacyNote />
      <SubmitRow submitting={submitting} error={error} blocked={consent.blocked} />
    </form>
  )
}

function useSuggestSubmit(card, onDone, consent) {
  const accessToken = useAuth((state) => state.accessToken)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const submit = async (body) => {
    if (submitting || consent.blocked) return
    setError('')
    setSubmitting(true)
    try {
      await postSuggest({ ...body, ...consent.fields }, accessToken || undefined)
      consent.remember()
      analytics.track('kbju_suggest_submitted', { card })
      onDone()
    } catch (err) {
      console.error('Failed to submit KBJU suggestion', err)
      setError(copy[errorCopyKey(err)])
    } finally {
      setSubmitting(false)
    }
  }

  return { submit, submitting, error }
}

function Field({ label, onChange, ...inputProps }) {
  return (
    <label className="feedback-form__field">
      <span className="feedback-form__label">{label}</span>
      <input
        className="feedback-form__input"
        onChange={(event) => onChange(event.target.value)}
        {...inputProps}
      />
    </label>
  )
}

function SubmitRow({ submitting, error, blocked }) {
  return (
    <>
      {error && (
        <p className="feedback-form__status feedback-form__status--error" role="alert">
          {error}
        </p>
      )}
      <div className="kbju-form__actions">
        <button type="submit" className="btn btn--primary" disabled={submitting || blocked}>
          {submitting ? 'Отправляем…' : copy.send}
        </button>
      </div>
    </>
  )
}
