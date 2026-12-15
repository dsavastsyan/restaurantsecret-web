import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Lock, Play } from 'lucide-react'
import { PART_THEMES, TELEGRAM_URL, TIER_LABELS, coverUrl } from './config'

/** Метка тарифа темы: «Основы», «Полный», «Максимум». */
export function TierChip({ tier }) {
  return <span className={`course-chip course-chip--tier-${tier}`}>{TIER_LABELS[tier]}</span>
}

/**
 * Обложка темы. Если есть файл public/course/covers/<номер темы>.webp, показывается он,
 * иначе градиент части курса с номером темы и иконкой.
 */
export function TopicCover({ topic, size = 'md' }) {
  const [imageFailed, setImageFailed] = useState(false)
  const theme = PART_THEMES[topic.part] || PART_THEMES[1]
  const { Icon } = theme
  return (
    <div
      className={`course-cover course-cover--${size}`}
      style={{ '--cov-from': theme.from, '--cov-to': theme.to, '--cov-ink': theme.ink }}
      aria-hidden="true"
    >
      <span className="course-cover__num">{topic.n}</span>
      <Icon className="course-cover__icon" size={size === 'lg' ? 34 : 24} strokeWidth={1.8} />
      {!imageFailed && (
        <img
          className="course-cover__img"
          src={coverUrl(topic.n)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
        />
      )}
    </div>
  )
}

/** Плеер-заглушка 16:9 с кнопкой play. Это не кнопка: видео пока нет. */
export function PlayerPlaceholder({ compact = false }) {
  return (
    <div className={`course-player${compact ? ' course-player--compact' : ''}`} role="img" aria-label="Видео появится здесь">
      <span className="course-player__play" aria-hidden="true">
        <Play size={compact ? 18 : 30} fill="currentColor" strokeWidth={0} />
      </span>
      <span className="course-player__label">Видео появится здесь</span>
    </div>
  )
}

const NOTES_BLOCKS = [
  { title: 'Коротко', lines: 2 },
  { title: 'Как это работает', lines: 3 },
  { title: 'Источники', lines: 2 },
]

/** Заглушка конспекта: структура заголовков без текста. */
export function NotesPlaceholder({ compact = false }) {
  return (
    <section className={`course-notes${compact ? ' course-notes--compact' : ''}`} aria-labelledby={compact ? undefined : 'course-notes-title'} aria-hidden={compact || undefined}>
      <h2 className="course-notes__title" id={compact ? undefined : 'course-notes-title'}>Конспект урока</h2>
      {!compact && <p className="course-notes__stub">Конспект урока появится здесь</p>}
      <div className="course-notes__blocks">
        {NOTES_BLOCKS.map((block) => (
          <div key={block.title} className="course-notes__block">
            <h3 className="course-notes__heading">{block.title}</h3>
            {Array.from({ length: block.lines }, (_, index) => (
              <span
                key={index}
                className={`course-notes__line${index === block.lines - 1 ? ' course-notes__line--short' : ''}`}
                aria-hidden="true"
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

export function ProgressBar({ value, max, label }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div
      className="course-progress-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
    >
      <span className="course-progress-bar__fill" style={{ width: `${percent}%` }} />
    </div>
  )
}

export function BackLink({ to, children }) {
  return (
    <Link className="course-back" to={to}>
      <span aria-hidden="true">←</span> {children}
    </Link>
  )
}

export function TelegramButton({ className = 'course-btn course-btn--ghost' }) {
  return (
    <a className={className} href={TELEGRAM_URL}>
      Подписаться на Telegram
    </a>
  )
}

/**
 * Экран урока: плеер, цель, конспект и список уроков темы справа (на узком экране ниже).
 * Используется и для бесплатного урока, и для урока в кабинете.
 */
export function LessonScreen({ lesson, crumb, items, action, footer }) {
  return (
    <div className="course-lesson">
      <div className="course-wrap course-lesson__top">{crumb}</div>
      <div className="course-wrap course-lesson__grid">
        <div className="course-lesson__main">
          <header className="course-lesson__header">
            <p className="course-eyebrow">Тема {lesson.topic.n}. {lesson.topic.title}</p>
            <h1 className="course-lesson__title">{lesson.title}</h1>
            {lesson.duration && <p className="course-lesson__meta">{lesson.duration}</p>}
          </header>
          <PlayerPlaceholder />
          {lesson.objective && (
            <p className="course-objective">
              <span className="course-objective__label">Цель урока</span>
              {lesson.objective.charAt(0).toUpperCase() + lesson.objective.slice(1)}
            </p>
          )}
          {action}
          <NotesPlaceholder />
        </div>
        <aside className="course-lesson__side" aria-label={`Уроки темы ${lesson.topic.n}`}>
          <p className="course-lesson__side-title">Уроки темы {lesson.topic.n}</p>
          <ul className="course-side-list">
            {items.map(({ lesson: item, state, to, hint }) => (
              <li key={item.id}>
                {state === 'locked' ? (
                  <span className="course-side-item is-locked" aria-disabled="true">
                    <Lock size={16} aria-hidden="true" />
                    <span className="course-side-item__title">{item.id} {item.title}</span>
                    {hint && <span className="course-side-item__hint">{hint}</span>}
                  </span>
                ) : (
                  <Link
                    className={`course-side-item${state === 'current' ? ' is-current' : ''}`}
                    to={to}
                    aria-current={state === 'current' ? 'page' : undefined}
                  >
                    {state === 'done' ? <Check size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                    <span className="course-side-item__title">{item.id} {item.title}</span>
                    {item.duration && <span className="course-side-item__hint">{item.duration}</span>}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {footer && <div className="course-wrap course-lesson__footer">{footer}</div>}
    </div>
  )
}

