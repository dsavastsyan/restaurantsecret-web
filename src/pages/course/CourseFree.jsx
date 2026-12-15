import React from 'react'
import { Link } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { findFreeLesson } from '@/lib/course'
import { COURSE_OUTLINE, COURSE_PATHS } from './config'
import { BackLink, LessonScreen, TelegramButton } from './CourseParts'
import './course.css'

export default function CourseFree() {
  useMeta({
    title: 'Бесплатный урок курса «Наука о фитнесе»',
    description: 'Бесплатный урок курса «Наука о фитнесе»: как силовая нагрузка увеличивает мышцу.',
    canonical: 'https://restaurantsecret.ru/telo-po-faktam/free/',
    robots: 'noindex, nofollow',
  })

  const lesson = findFreeLesson(COURSE_OUTLINE)

  if (!lesson) {
    return (
      <div className="course-page">
        <div className="course-wrap course-lesson__top"><BackLink to={COURSE_PATHS.base}>К курсу</BackLink></div>
        <div className="course-wrap"><h1 className="course-lesson__title">Бесплатный урок скоро появится</h1></div>
      </div>
    )
  }

  // В боковом списке видны все уроки темы: остальные откроются в курсе.
  const items = lesson.topic.lessons.map((item) => ({
    lesson: item,
    state: item.id === lesson.id ? 'current' : 'locked',
    to: COURSE_PATHS.free,
    hint: 'в курсе',
  }))

  return (
    <div className="course-page">
      <LessonScreen
        lesson={lesson}
        crumb={<BackLink to={COURSE_PATHS.base}>К описанию курса</BackLink>}
        items={items}
        action={<p className="course-free-note">Этот урок открыт без оплаты и без карты.</p>}
        footer={(
          <section className="course-cta" aria-labelledby="course-free-cta-title">
            <div>
              <h2 className="course-cta__title" id="course-free-cta-title">Хотите разобрать остальные темы?</h2>
              <p className="course-cta__text">Выберите тариф по глубине: от основных выводов до разбора исследований.</p>
            </div>
            <div className="course-cta__actions">
              <Link className="course-btn course-btn--primary course-btn--lg" to={COURSE_PATHS.tariffs}>Продолжить курс</Link>
              <TelegramButton className="course-btn course-btn--ghost course-btn--lg" />
            </div>
          </section>
        )}
      />
    </div>
  )
}
