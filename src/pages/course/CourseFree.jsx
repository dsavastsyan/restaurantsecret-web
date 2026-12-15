import React from 'react'
import { Link } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { capitalizeFirst, findFreeLesson } from '@/lib/course'
import { COURSE_OUTLINE } from './config'
import { BackLink, NotesPlaceholder, TelegramButton, VideoPlaceholder } from './CoursePlaceholders'
import './course.css'

export default function CourseFree() {
  useMeta({
    title: 'Бесплатный урок курса «Наука о фитнесе»',
    description: 'Бесплатный урок курса «Наука о фитнесе»: как силовая нагрузка увеличивает мышцу.',
    canonical: 'https://restaurantsecret.ru/course/free/',
    robots: 'noindex, nofollow',
  })

  const lesson = findFreeLesson(COURSE_OUTLINE)

  if (!lesson) {
    return (
      <div className="course-page">
        <BackLink to="/course">К курсу</BackLink>
        <h1 className="course-lesson__title">Бесплатный урок скоро появится</h1>
      </div>
    )
  }

  return (
    <div className="course-page">
      <BackLink to="/course">К курсу</BackLink>
      <header className="course-lesson__header">
        <p className="course-eyebrow">Бесплатный урок</p>
        <h1 className="course-lesson__title">{lesson.title}</h1>
        <p className="course-lesson__meta">
          Тема {lesson.topic.n}. {lesson.topic.title}
          {lesson.duration ? ` · ${lesson.duration}` : ''}
        </p>
      </header>

      <VideoPlaceholder />

      {lesson.objective && (
        <p className="course-objective">
          <span className="course-objective__label">Цель урока</span>
          {capitalizeFirst(lesson.objective)}
        </p>
      )}

      <NotesPlaceholder />

      <section className="course-cta" aria-labelledby="course-free-cta-title">
        <h2 className="course-cta__title" id="course-free-cta-title">Хотите разобрать остальные темы?</h2>
        <p className="course-cta__text">Выберите тариф по глубине: от основных выводов до разбора исследований.</p>
        <div className="course-cta__actions">
          <Link className="btn btn--primary course-btn" to="/course#tariffs">Продолжить курс</Link>
          <TelegramButton />
        </div>
      </section>
    </div>
  )
}
