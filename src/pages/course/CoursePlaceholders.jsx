import React from 'react'
import { Link } from 'react-router-dom'
import { TELEGRAM_URL } from './config'

export function VideoPlaceholder() {
  return (
    <div className="course-video" role="img" aria-label="Видео появится здесь">
      <span className="course-video__label">Видео появится здесь</span>
    </div>
  )
}

// Заглушка конспекта: тексты уроков на сайт не переносятся, показываем только структуру заголовков.
const NOTES_HEADINGS = ['Коротко', 'Как это работает', 'Что говорят исследования', 'Источники']

export function NotesPlaceholder() {
  return (
    <section className="course-notes" aria-labelledby="course-notes-title">
      <h2 className="course-notes__title" id="course-notes-title">Конспект урока</h2>
      <p className="course-notes__stub">Конспект урока появится здесь</p>
      <ul className="course-notes__outline" aria-label="Структура конспекта">
        {NOTES_HEADINGS.map((heading) => (
          <li key={heading} className="course-notes__item">
            <h3 className="course-notes__heading">{heading}</h3>
            <span className="course-notes__line" aria-hidden="true" />
            <span className="course-notes__line course-notes__line--short" aria-hidden="true" />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function BackLink({ to, children }) {
  return (
    <Link className="course-back" to={to}>
      <span aria-hidden="true">←</span> {children}
    </Link>
  )
}

export function TelegramButton() {
  return (
    <a className="btn btn--ghost course-btn" href={TELEGRAM_URL}>
      Подписаться на Telegram
    </a>
  )
}
