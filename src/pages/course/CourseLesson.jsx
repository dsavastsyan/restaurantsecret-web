import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Lock } from 'lucide-react'
import { useMeta } from '@/lib/useMeta'
import { findLesson, getLessonNeighbors, isTierIncluded } from '@/lib/course'
import { COURSE_OUTLINE, COURSE_PATHS, TIER, TIER_LABELS } from './config'
import { BackLink, LessonScreen, ProgressBar } from './CourseParts'
import useCourseProgress from './useCourseProgress'
import './course.css'

export default function CourseLesson() {
  const { lessonId = '' } = useParams()
  const lesson = findLesson(COURSE_OUTLINE, lessonId)
  const { done, toggle } = useCourseProgress()

  useMeta({
    title: lesson ? `${lesson.title}: курс «Наука о фитнесе»` : 'Урок не найден: курс «Наука о фитнесе»',
    description: 'Урок курса «Наука о фитнесе».',
    canonical: `https://restaurantsecret.ru/telo-po-faktam/learn/${encodeURIComponent(lessonId)}/`,
    robots: 'noindex, nofollow',
  })

  if (!lesson) {
    return (
      <div className="course-page">
        <div className="course-wrap course-lesson__top"><BackLink to={COURSE_PATHS.learn}>К списку тем</BackLink></div>
        <div className="course-wrap course-notfound">
          <h1 className="course-lesson__title">Урок не найден</h1>
          <p className="course-lesson__meta">Проверьте адрес или вернитесь к списку тем.</p>
        </div>
      </div>
    )
  }

  const included = isTierIncluded(lesson.topic.tier, TIER)
  const { prev, next } = getLessonNeighbors(COURSE_OUTLINE, lesson.id)
  const isDone = done.includes(lesson.id)
  const topicDone = lesson.topic.lessons.filter((item) => done.includes(item.id)).length

  const items = lesson.topic.lessons.map((item) => ({
    lesson: item,
    state: !included ? 'locked' : item.id === lesson.id ? 'current' : done.includes(item.id) ? 'done' : 'open',
    to: COURSE_PATHS.lesson(item.id),
    hint: `с тарифом «${TIER_LABELS[lesson.topic.tier]}»`,
  }))

  const crumb = (
    <div className="course-lesson__crumb">
      <BackLink to={COURSE_PATHS.learn}>К списку тем</BackLink>
      {included && (
        <div className="course-lesson__topic-progress">
          <span>Пройдено в теме: {topicDone} из {lesson.topic.lessons.length}</span>
          <ProgressBar value={topicDone} max={lesson.topic.lessons.length} label="Прогресс по теме" />
        </div>
      )}
    </div>
  )

  const pager = (
    <nav className="course-pager" aria-label="Переход между уроками">
      {prev ? (
        <Link className="course-pager__link" to={COURSE_PATHS.lesson(prev.id)} rel="prev">
          <span className="course-pager__dir">Предыдущий урок</span>
          <span className="course-pager__title">{prev.id} {prev.title}</span>
        </Link>
      ) : <span />}
      {next ? (
        <Link className="course-pager__link course-pager__link--next" to={COURSE_PATHS.lesson(next.id)} rel="next">
          <span className="course-pager__dir">Следующий урок</span>
          <span className="course-pager__title">{next.id} {next.title}</span>
        </Link>
      ) : <span />}
    </nav>
  )

  if (!included) {
    return (
      <div className="course-page">
        <div className="course-wrap course-lesson__top">{crumb}</div>
        <div className="course-wrap">
          <div className="course-locked">
            <Lock size={26} aria-hidden="true" />
            <h1 className="course-lesson__title">{lesson.title}</h1>
            <p>Этот урок откроется с тарифом «{TIER_LABELS[lesson.topic.tier]}».</p>
            <Link className="course-btn course-btn--primary course-btn--lg" to={COURSE_PATHS.tariffs}>Посмотреть тарифы</Link>
          </div>
        </div>
        <div className="course-wrap course-lesson__footer">{pager}</div>
      </div>
    )
  }

  return (
    <div className="course-page">
      <LessonScreen
        lesson={lesson}
        crumb={crumb}
        items={items}
        action={(
          <button
            type="button"
            className={`course-btn course-btn--lg course-done${isDone ? ' course-btn--ghost' : ' course-btn--primary'}`}
            aria-pressed={isDone}
            onClick={() => toggle(lesson.id)}
          >
            {isDone && <Check size={18} aria-hidden="true" />}
            {isDone ? 'Урок пройден' : 'Отметить пройденным'}
          </button>
        )}
        footer={pager}
      />
    </div>
  )
}
