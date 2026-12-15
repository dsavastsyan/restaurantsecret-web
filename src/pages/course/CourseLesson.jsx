import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Lock } from 'lucide-react'
import { useMeta } from '@/lib/useMeta'
import { capitalizeFirst, findLesson, getLessonNeighbors, isTierIncluded } from '@/lib/course'
import { COURSE_OUTLINE, TIER, TIER_LABELS } from './config'
import { BackLink, NotesPlaceholder, VideoPlaceholder } from './CoursePlaceholders'
import useCourseProgress from './useCourseProgress'
import './course.css'

export default function CourseLesson() {
  const { lessonId = '' } = useParams()
  const lesson = findLesson(COURSE_OUTLINE, lessonId)
  const { done, toggle } = useCourseProgress()

  useMeta({
    title: lesson ? `${lesson.title}: курс «Наука о фитнесе»` : 'Урок не найден: курс «Наука о фитнесе»',
    description: 'Урок курса «Наука о фитнесе».',
    canonical: `https://restaurantsecret.ru/course/learn/${encodeURIComponent(lessonId)}/`,
    robots: 'noindex, nofollow',
  })

  if (!lesson) {
    return (
      <div className="course-page">
        <BackLink to="/course/learn">К списку тем</BackLink>
        <h1 className="course-lesson__title">Урок не найден</h1>
        <p className="course-lesson__meta">Проверьте адрес или вернитесь к списку тем.</p>
      </div>
    )
  }

  const included = isTierIncluded(lesson.topic.tier, TIER)
  const { prev, next } = getLessonNeighbors(COURSE_OUTLINE, lesson.id)
  const isDone = done.includes(lesson.id)

  return (
    <div className="course-page">
      <BackLink to="/course/learn">К списку тем</BackLink>
      <header className="course-lesson__header">
        <p className="course-eyebrow">Тема {lesson.topic.n}. {lesson.topic.title}</p>
        <h1 className="course-lesson__title">{lesson.title}</h1>
        {lesson.duration && <p className="course-lesson__meta">{lesson.duration}</p>}
      </header>

      {!included ? (
        <div className="course-locked">
          <Lock size={22} aria-hidden="true" />
          <p>Этот урок откроется с тарифом «{TIER_LABELS[lesson.topic.tier]}».</p>
          <Link className="btn btn--primary course-btn" to="/course#tariffs">Посмотреть тарифы</Link>
        </div>
      ) : (
        <>
          <VideoPlaceholder />

          {lesson.objective && (
            <p className="course-objective">
              <span className="course-objective__label">Цель урока</span>
              {capitalizeFirst(lesson.objective)}
            </p>
          )}

          <button
            type="button"
            className={`btn course-btn course-done${isDone ? ' is-done btn--ghost' : ' btn--primary'}`}
            aria-pressed={isDone}
            onClick={() => toggle(lesson.id)}
          >
            {isDone && <Check size={16} aria-hidden="true" />}
            {isDone ? 'Урок пройден' : 'Отметить пройденным'}
          </button>

          <NotesPlaceholder />
        </>
      )}

      <nav className="course-pager" aria-label="Переход между уроками">
        {prev ? (
          <Link className="course-pager__link" to={`/course/learn/${prev.id}`} rel="prev">
            <span className="course-pager__dir">Предыдущий урок</span>
            <span className="course-pager__title">{prev.id} {prev.title}</span>
          </Link>
        ) : <span />}
        {next ? (
          <Link className="course-pager__link course-pager__link--next" to={`/course/learn/${next.id}`} rel="next">
            <span className="course-pager__dir">Следующий урок</span>
            <span className="course-pager__title">{next.id} {next.title}</span>
          </Link>
        ) : <span />}
      </nav>
    </div>
  )
}
