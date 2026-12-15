import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { countTopicsForTier, findFreeLesson, groupTopicsByPart } from '@/lib/course'
import { COURSE_OUTLINE, TIER_CARDS, TIER_LABELS, formatRub, pluralizeRu } from './config'
import './course.css'

// Строка продавца совпадает с футером сайта (src/components/Footer.jsx), это проверяет tests/course.test.js.
export const SELLER_LINE = 'Самозанятое лицо (НПД), Савастьян Дарья, ИНН 771007750946'

const HOW_IT_WORKS = [
  { title: 'Разовая оплата', text: 'Платите один раз за выбранный тариф. Подписки и автопродления нет.' },
  { title: 'Без чата и кураторов', text: 'Вы учитесь сами и в своём темпе: смотрите уроки и читайте конспекты.' },
  { title: 'Разбор исследований', text: 'Выводы курса опираются на научные работы, на них даны ссылки.' },
]

function scrollToHash(hash) {
  if (!hash) return
  const target = document.getElementById(hash.slice(1))
  if (target) target.scrollIntoView({ block: 'start' })
}

function TopicRow({ topic, freeLessonId }) {
  const tierLabel = TIER_LABELS[topic.tier]
  const hasLessons = topic.lessons.length > 0
  const head = (
    <>
      <span className="course-topic__num">{topic.n}</span>
      <span className="course-topic__title">{topic.title}</span>
      <span className="course-topic__meta">
        <span className="course-chip">{tierLabel}</span>
        {!hasLessons && <span className="course-chip course-chip--soon">скоро</span>}
        {hasLessons && (
          <span className="course-chip">
            {topic.lessons.length} {pluralizeRu(topic.lessons.length, 'урок', 'урока', 'уроков')}
          </span>
        )}
      </span>
    </>
  )
  if (!hasLessons) {
    return <li className="course-topic course-topic--static">{head}</li>
  }
  return (
    <li className="course-topic">
      <details className="course-topic__details">
        <summary className="course-topic__summary">{head}</summary>
        <ul className="course-lessons">
          {topic.lessons.map((lesson) => (
            <li key={lesson.id} className="course-lessons__item">
              <span className="course-lessons__id">{lesson.id}</span>
              <span className="course-lessons__title">{lesson.title}</span>
              {lesson.id === freeLessonId && (
                <Link className="course-chip course-chip--free" to="/course/free">бесплатно</Link>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

export default function CoursePage() {
  useMeta({
    title: 'Наука о фитнесе: курс «Тело по фактам»',
    description: 'Курс о том, как тренировки работают в теле: разбор исследований простым языком.',
    canonical: 'https://restaurantsecret.ru/course/',
    robots: 'noindex, nofollow',
  })

  const location = useLocation()
  const [stubTier, setStubTier] = useState(null)
  const parts = groupTopicsByPart(COURSE_OUTLINE)
  const totalTopics = COURSE_OUTLINE.topics.length
  const freeLesson = findFreeLesson(COURSE_OUTLINE)

  // AppShell прокручивает страницу вверх при переходе, поэтому к якорю идём уже после него.
  useEffect(() => {
    if (!location.hash) return undefined
    const timers = [60, 250].map((delay) => window.setTimeout(() => scrollToHash(location.hash), delay))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [location.hash])

  return (
    <div className="course-page">
      <section className="course-hero" aria-labelledby="course-title">
        <p className="course-eyebrow">Тело по фактам</p>
        <h1 className="course-hero__title" id="course-title">Наука о тренировках простым языком</h1>
        <p className="course-hero__lead">
          Курс «Наука о фитнесе»: {totalTopics} {pluralizeRu(totalTopics, 'тема', 'темы', 'тем')} о том, как тело получает энергию,
          отвечает на нагрузку и восстанавливается. Разбираем исследования, а не мнения.
        </p>
        <div className="course-hero__actions">
          <Link className="btn btn--primary course-btn" to="/course/free">Смотреть бесплатный урок</Link>
          <a className="btn btn--ghost course-btn" href="#tariffs">Выбрать тариф</a>
        </div>
        {freeLesson && (
          <p className="course-hero__hint">Бесплатный урок: «{freeLesson.title}»</p>
        )}
      </section>

      <section className="course-section" aria-labelledby="course-how-title">
        <h2 className="course-section__title" id="course-how-title">Как устроен курс</h2>
        <ul className="course-how">
          {HOW_IT_WORKS.map((item) => (
            <li key={item.title} className="course-how__item">
              <h3 className="course-how__title">{item.title}</h3>
              <p className="course-how__text">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="course-section" id="tariffs" aria-labelledby="course-tariffs-title">
        <h2 className="course-section__title" id="course-tariffs-title">Тарифы</h2>
        <p className="course-section__lead">Три тарифа отличаются глубиной: чем выше тариф, тем больше тем и объяснений.</p>
        <ul className="course-tariffs">
          {TIER_CARDS.map((tier) => {
            const topics = countTopicsForTier(COURSE_OUTLINE, tier.id)
            return (
              <li key={tier.id} className="course-tariff">
                <h3 className="course-tariff__title">{tier.title}</h3>
                <p className="course-tariff__price">{formatRub(tier.price)}</p>
                <p className="course-tariff__note">Цена на старте продаж</p>
                <p className="course-tariff__lead">{tier.lead}</p>
                <ul className="course-tariff__list">
                  <li>{topics} {pluralizeRu(topics, 'тема', 'темы', 'тем')} из {totalTopics}</li>
                  {tier.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
                <button
                  type="button"
                  className="btn btn--primary course-btn course-tariff__buy"
                  onClick={() => setStubTier(tier.id)}
                  aria-describedby={stubTier === tier.id ? `course-stub-${tier.id}` : undefined}
                >
                  Выбрать «{tier.title}»
                </button>
                <p
                  className="course-tariff__stub"
                  id={`course-stub-${tier.id}`}
                  role="status"
                >
                  {stubTier === tier.id ? 'Оплата откроется скоро' : ''}
                </p>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="course-section" aria-labelledby="course-program-title">
        <h2 className="course-section__title" id="course-program-title">Программа</h2>
        <p className="course-section__lead">Темы, которых пока нет в записи, отмечены «скоро».</p>
        <div className="course-program">
          {parts.map((part, index) => (
            <details key={part.n} className="course-part" open={index === 0}>
              <summary className="course-part__summary">
                <span className="course-part__name">Часть {part.n}. {part.title}</span>
                <span className="course-part__count">{part.topics.length} {pluralizeRu(part.topics.length, 'тема', 'темы', 'тем')}</span>
              </summary>
              <ul className="course-topics">
                {part.topics.map((topic) => (
                  <TopicRow key={topic.n} topic={topic} freeLessonId={freeLesson?.id} />
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className="course-section course-legal" aria-labelledby="course-legal-title">
        <h2 className="course-section__title" id="course-legal-title">Важно знать</h2>
        <p className="course-legal__text">
          Курс содержит разбор исследований. Это не медицинская консультация и не персональные рекомендации.
        </p>
        <p className="course-legal__text">
          Продавец: {SELLER_LINE}. <Link to="/support">Контакты и поддержка</Link>
        </p>
      </section>
    </div>
  )
}
