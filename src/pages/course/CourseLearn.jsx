import React from 'react'
import { Link } from 'react-router-dom'
import { Check, Lock, Play } from 'lucide-react'
import { useMeta } from '@/lib/useMeta'
import { flattenLessons, formatApproxMinutes, getTopicStats, groupTopicsByPart, isTierIncluded, pluralizeRu } from '@/lib/course'
import { COURSE_OUTLINE, COURSE_PATHS, PART_THEMES, TIER, TIER_LABELS } from './config'
import { BackLink, ProgressBar, TierChip, TopicCover } from './CourseParts'
import useCourseProgress from './useCourseProgress'
import './course.css'

function LearnTopic({ topic, done }) {
  const included = isTierIncluded(topic.tier, TIER)
  const stats = getTopicStats(topic)
  const doneCount = topic.lessons.filter((lesson) => done.includes(lesson.id)).length
  const requiredLabel = TIER_LABELS[topic.tier]
  return (
    <li className={`course-learn-topic${included ? '' : ' is-locked'}`}>
      <div className="course-learn-topic__head">
        <TopicCover topic={topic} />
        <div className="course-learn-topic__info">
          <h3 className="course-learn-topic__title">{topic.title}</h3>
          <p className="course-learn-topic__meta">
            {topic.lessons.length > 0 ? (
              <>
                <span>
                  {included ? `Пройдено ${doneCount} из ${topic.lessons.length}` : `${topic.lessons.length} ${pluralizeRu(topic.lessons.length, 'урок', 'урока', 'уроков')}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatApproxMinutes(stats.durations.mid)}</span>
              </>
            ) : (
              <span className="course-chip course-chip--soon">скоро</span>
            )}
            <TierChip tier={topic.tier} />
          </p>
          {!included && (
            <p className="course-learn-topic__lock"><Lock size={14} aria-hidden="true" /> Откроется с тарифом «{requiredLabel}»</p>
          )}
        </div>
      </div>
      {topic.lessons.length > 0 && (
        <ul className="course-learn-lessons">
          {topic.lessons.map((lesson) => {
            const isDone = done.includes(lesson.id)
            if (!included) {
              return (
                <li key={lesson.id} className="course-learn-lesson is-locked" aria-disabled="true">
                  <Lock size={16} aria-hidden="true" />
                  <span className="course-learn-lesson__title">{lesson.id} {lesson.title}</span>
                  <span className="course-learn-lesson__hint">с тарифом «{requiredLabel}»</span>
                </li>
              )
            }
            return (
              <li key={lesson.id} className="course-learn-lesson">
                <Link className="course-learn-lesson__link" to={COURSE_PATHS.lesson(lesson.id)}>
                  {isDone ? <Check size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  <span className="course-learn-lesson__title">{lesson.id} {lesson.title}</span>
                  {isDone && <span className="course-chip course-chip--free">пройден</span>}
                  {lesson.duration && <span className="course-learn-lesson__hint">{lesson.duration}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

export default function CourseLearn() {
  useMeta({
    title: 'Личный кабинет курса «Наука о фитнесе»',
    description: 'Демо личного кабинета курса «Наука о фитнесе».',
    canonical: 'https://restaurantsecret.ru/telo-po-faktam/learn/',
    robots: 'noindex, nofollow',
  })

  const { done, reset } = useCourseProgress()
  const parts = groupTopicsByPart(COURSE_OUTLINE)
  const available = flattenLessons(COURSE_OUTLINE).filter((lesson) => isTierIncluded(lesson.topic.tier, TIER))
  const doneCount = available.filter((lesson) => done.includes(lesson.id)).length

  return (
    <div className="course-page">
      <div className="course-wrap course-lesson__top"><BackLink to={COURSE_PATHS.base}>К описанию курса</BackLink></div>
      <div className="course-wrap">
        <header className="course-cabinet">
          <div>
            <p className="course-eyebrow">Личный кабинет</p>
            <h1 className="course-lesson__title">Курс «Наука о фитнесе»</h1>
            <p className="course-lesson__meta">Ваш тариф: <strong>{TIER_LABELS[TIER]}</strong></p>
          </div>
          <div className="course-cabinet__progress" role="status">
            <span className="course-cabinet__count">Пройдено {doneCount} из {available.length} {pluralizeRu(available.length, 'урока', 'уроков', 'уроков')}</span>
            <ProgressBar value={doneCount} max={available.length} label="Общий прогресс" />
            <button type="button" className="course-linkbtn" onClick={reset} disabled={done.length === 0}>
              Сбросить прогресс
            </button>
          </div>
        </header>
        <p className="course-demo-note">
          Это демо: вход и оплата пока не подключены, прогресс хранится только в этом браузере.
        </p>

        {parts.map((part) => {
          const theme = PART_THEMES[part.n] || PART_THEMES[1]
          const { Icon } = theme
          return (
            <section key={part.n} className="course-learn-part" aria-labelledby={`course-learn-part-${part.n}`}>
              <h2 className="course-learn-part__title" id={`course-learn-part-${part.n}`}>
                <span
                  className="course-part__badge"
                  style={{ '--cov-from': theme.from, '--cov-to': theme.to, '--cov-ink': theme.ink }}
                  aria-hidden="true"
                >
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                Часть {part.n}. {part.title}
              </h2>
              <ul className="course-learn-topics">
                {part.topics.map((topic) => <LearnTopic key={topic.n} topic={topic} done={done} />)}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
