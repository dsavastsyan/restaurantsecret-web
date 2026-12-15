import React from 'react'
import { Link } from 'react-router-dom'
import { Check, Lock, Play } from 'lucide-react'
import { useMeta } from '@/lib/useMeta'
import { flattenLessons, groupTopicsByPart, isTierIncluded } from '@/lib/course'
import { COURSE_OUTLINE, TIER, TIER_LABELS, pluralizeRu } from './config'
import { BackLink } from './CoursePlaceholders'
import useCourseProgress from './useCourseProgress'
import './course.css'

function TopicBlock({ topic, done }) {
  const included = isTierIncluded(topic.tier, TIER)
  const requiredLabel = TIER_LABELS[topic.tier]
  return (
    <li className={`course-learn-topic${included ? '' : ' is-locked'}`}>
      <div className="course-learn-topic__head">
        <span className="course-topic__num">{topic.n}</span>
        <h4 className="course-learn-topic__title">{topic.title}</h4>
        {!included && (
          <span className="course-chip course-chip--lock">
            <Lock size={13} aria-hidden="true" /> Откроется с тарифом «{requiredLabel}»
          </span>
        )}
        {included && topic.lessons.length === 0 && <span className="course-chip course-chip--soon">скоро</span>}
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
                  <span className="course-learn-lesson__hint">Откроется с тарифом «{requiredLabel}»</span>
                </li>
              )
            }
            return (
              <li key={lesson.id} className="course-learn-lesson">
                <Link className="course-learn-lesson__link" to={`/course/learn/${lesson.id}`}>
                  {isDone ? <Check size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  <span className="course-learn-lesson__title">{lesson.id} {lesson.title}</span>
                  {isDone && <span className="course-chip course-chip--done">пройден</span>}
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
    canonical: 'https://restaurantsecret.ru/course/learn/',
    robots: 'noindex, nofollow',
  })

  const { done, reset } = useCourseProgress()
  const parts = groupTopicsByPart(COURSE_OUTLINE)
  const available = flattenLessons(COURSE_OUTLINE).filter((lesson) => isTierIncluded(lesson.topic.tier, TIER))
  const doneCount = available.filter((lesson) => done.includes(lesson.id)).length

  return (
    <div className="course-page">
      <BackLink to="/course">К описанию курса</BackLink>
      <header className="course-lesson__header">
        <p className="course-eyebrow">Личный кабинет</p>
        <h1 className="course-lesson__title">Курс «Наука о фитнесе»</h1>
        <p className="course-lesson__meta">
          Ваш тариф: <strong>{TIER_LABELS[TIER]}</strong>
        </p>
      </header>

      <p className="course-demo-note">
        Это демо: вход и оплата пока не подключены, прогресс хранится только в этом браузере.
      </p>

      <div className="course-progress" role="status">
        <span>Пройдено {doneCount} из {available.length} {pluralizeRu(available.length, 'урока', 'уроков', 'уроков')}</span>
        <button type="button" className="course-linkbtn" onClick={reset} disabled={done.length === 0}>
          Сбросить прогресс
        </button>
      </div>

      {parts.map((part) => (
        <section key={part.n} className="course-section" aria-labelledby={`course-learn-part-${part.n}`}>
          <h3 className="course-learn-part" id={`course-learn-part-${part.n}`}>Часть {part.n}. {part.title}</h3>
          <ul className="course-learn-topics">
            {part.topics.map((topic) => <TopicBlock key={topic.n} topic={topic} done={done} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}
