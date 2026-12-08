import { useRef, useState } from 'react'

import { PhotoIcon } from '@/components/MenuRedesign/icons'
import { postMenuSubmission, presignMenuUpload, uploadMenuFile } from '@/lib/api'
import {
  FILE_ACCEPT,
  MAX_LINK_LENGTH,
  addFiles,
  errorCopyKey,
  normalizeMenuLink,
  sendMenuSubmission,
} from '@/lib/kbjuSubmission'
import { analytics } from '@/services/analytics'
import { useAuth } from '@/store/auth'

import copy from './copy.ru.json'
import PrivacyNote from './PrivacyNote'
import './kbju.css'

// Одна форма на три места: кнопка «Добавить КБЖУ» на ресторане, продолжение жалобы
// на блюдо и страница /suggest-kbju. `restaurant` задан, когда ресторан уже известен.
export default function MenuSubmissionForm({
  source,
  restaurant,
  dishName,
  withComment = true,
  followUp = false,
  onDone,
  onSkip,
}) {
  const accessToken = useAuth((state) => state.accessToken)
  const askRestaurant = !restaurant
  const [restaurantName, setRestaurantName] = useState('')
  const [city, setCity] = useState('')
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [comment, setComment] = useState('')
  const [files, setFiles] = useState([])
  // После жалобы на блюдо поле ссылки открывается по кнопке «Вставить ссылку».
  const [isLinkOpen, setIsLinkOpen] = useState(!followUp)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef(null)
  const uploadedRef = useRef(new Map())

  const hasStarted = !followUp || files.length > 0 || isLinkOpen

  const handleFiles = (event) => {
    const next = addFiles(files, Array.from(event.target.files || []))
    event.target.value = ''
    setFiles(next.files)
    setError(next.rejected ? copy.error_file : next.overflow ? copy.files_hint_web : '')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const url = normalizeMenuLink(link)
    if (url === null || (!url && files.length === 0)) {
      setError(copy.need_something)
      return
    }

    setError('')
    setSubmitting(true)
    try {
      await sendMenuSubmission(
        {
          fields: {
            restaurant_name: restaurant?.name || restaurantName,
            restaurant_slug: restaurant?.slug,
            city,
            dish_name: dishName?.slice(0, 200),
            url,
            comment,
            email,
          },
          files,
          uploaded: uploadedRef.current,
        },
        {
          presign: (body) => presignMenuUpload(body, accessToken || undefined),
          upload: uploadMenuFile,
          submit: (body) => postMenuSubmission(body, accessToken || undefined),
        },
      )
      analytics.track('kbju_submitted', {
        source,
        restaurant_slug: restaurant?.slug,
        files: files.length,
        has_link: Boolean(url),
      })
      onDone?.()
    } catch (err) {
      console.error('Failed to send menu', err)
      analytics.track('kbju_submit_failed', {
        source,
        error: err?.payload?.error || err?.status || 'request_failed',
      })
      setError(copy[errorCopyKey(err)])
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="kbju-form" onSubmit={handleSubmit}>
      {askRestaurant && (
        <>
          <label className="feedback-form__field">
            <span className="feedback-form__label">{copy.field_restaurant}</span>
            <input
              className="feedback-form__input"
              value={restaurantName}
              onChange={(event) => setRestaurantName(event.target.value)}
              minLength={2}
              maxLength={200}
              required
            />
          </label>
          <label className="feedback-form__field">
            <span className="feedback-form__label">{copy.field_city}</span>
            <input
              className="feedback-form__input"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              minLength={2}
              maxLength={100}
              autoComplete="address-level2"
            />
          </label>
        </>
      )}

      <div className="kbju-files">
        <input
          ref={inputRef}
          type="file"
          accept={FILE_ACCEPT}
          multiple
          hidden
          onChange={handleFiles}
        />
        <button
          type="button"
          className="kbju-files__add"
          onClick={() => inputRef.current?.click()}
          disabled={submitting}
        >
          <PhotoIcon />
          <span>{copy.add_file}</span>
        </button>
        <span className="kbju-files__hint">{copy.files_hint_web}</span>
        {files.length > 0 && (
          <ul className="kbju-files__list">
            {files.map((file, index) => (
              <li key={`${file.name}-${file.size}-${index}`}>
                <span className="kbju-files__name">{file.name}</span>
                <button
                  type="button"
                  className="kbju-files__remove"
                  aria-label={`Убрать ${file.name}`}
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                  disabled={submitting}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isLinkOpen ? (
        <label className="feedback-form__field">
          <span className="feedback-form__label">{copy.link_field}</span>
          <input
            className="feedback-form__input"
            value={link}
            onChange={(event) => {
              setLink(event.target.value)
              setError('')
            }}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={MAX_LINK_LENGTH}
            autoFocus={followUp}
          />
        </label>
      ) : (
        <button type="button" className="kbju-files__add" onClick={() => setIsLinkOpen(true)}>
          <span>{copy.add_link}</span>
        </button>
      )}

      {withComment && (
        <label className="feedback-form__field">
          <span className="feedback-form__label">{copy.comment_field}</span>
          <textarea
            className="feedback-form__textarea kbju-form__comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </label>
      )}

      {askRestaurant && (
        <label className="feedback-form__field">
          <span className="feedback-form__label">{copy.field_email_optional}</span>
          <input
            className="feedback-form__input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={255}
            autoComplete="email"
          />
        </label>
      )}

      {hasStarted && <p className="kbju-form__notice">{copy.files_notice}</p>}
      {askRestaurant && <PrivacyNote />}

      {error && (
        <p className="feedback-form__status feedback-form__status--error" role="alert">
          {error}
        </p>
      )}

      <div className="kbju-form__actions">
        {onSkip && (
          <button type="button" className="btn btn--ghost" onClick={onSkip}>
            {copy.not_now}
          </button>
        )}
        {hasStarted && (
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Отправляем…' : copy.send}
          </button>
        )}
      </div>
    </form>
  )
}
