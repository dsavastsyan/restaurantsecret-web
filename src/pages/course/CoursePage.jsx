import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, FileText, Link2, Mail, Send, ShieldCheck, Sparkles, Video, X } from 'lucide-react'
import { useMeta } from '@/lib/useMeta'
import {
  countTopicsForTier,
  findFreeLesson,
  formatApproxMinutes,
  getCourseStats,
  getTopicStats,
  groupTopicsByPart,
} from '@/lib/course'
import {
  COURSE_OUTLINE,
  COURSE_PATHS,
  FAQ,
  FOR_WHOM,
  HOW_IT_WORKS_STEPS,
  PART_THEMES,
  SELLER_LINE,
  SOURCE_EXAMPLE,
  SUPPORT_EMAIL,
  SUPPORT_TELEGRAM,
  TIER_CARDS,
  formatRub,
  pluralizeRu,
} from './config'
import { NotesPlaceholder, PlayerPlaceholder, TierChip, TopicCover } from './CourseParts'
import './course.css'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function scrollToId(id) {
  const target = document.getElementById(id)
  if (!target) return
  const reduce = window.matchMedia?.(REDUCED_MOTION).matches
  target.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
}

function lessonsWord(count) {
  return `${count} ${pluralizeRu(count, 'урок', 'урока', 'уроков')}`
}

function topicsWord(count) {
  return `${count} ${pluralizeRu(count, 'тема', 'темы', 'тем')}`
}

/* ---------- Первый экран ---------- */

function Hero({ stats, tiersAnchor }) {
  const lessonBounds = stats.lessonBounds
  const benefits = [
    {
      Icon: Video,
      title: lessonBounds ? `Видеоуроки от ${lessonBounds.min} до ${lessonBounds.max} минут` : 'Короткие видеоуроки',
      text: 'Одна мысль за урок, без длинных лекций',
    },
    { Icon: FileText, title: 'Конспект к каждому уроку', text: 'Коротко, как это работает и источники' },
    { Icon: Link2, title: 'Ссылки на исследования', text: 'Любой вывод можно проверить самому' },
    { Icon: ShieldCheck, title: 'Честные границы выводов', text: 'Что исследование не доказывает' },
  ]
  return (
    <header className="course-hero" id="course-hero" aria-labelledby="course-title">
      <div className="course-wrap course-hero__grid">
        <div className="course-hero__text">
          <p className="course-pill"><Sparkles size={15} aria-hidden="true" /> Курс «Наука о фитнесе»</p>
          <h1 className="course-hero__title" id="course-title">
            Наука о тренировках <span>простым языком</span>
          </h1>
          <p className="course-hero__lead">
            Короткие видеоуроки и конспекты о том, как тело получает энергию, отвечает на нагрузку и восстанавливается.
            Разбираем исследования, а не мнения.
          </p>
          <div className="course-hero__actions" id="course-hero-actions">
            <Link className="course-btn course-btn--primary course-btn--lg" to={COURSE_PATHS.free}>
              Смотреть бесплатный урок
            </Link>
            <a
              className="course-btn course-btn--ghost course-btn--lg"
              href={tiersAnchor}
              onClick={(event) => {
                event.preventDefault()
                scrollToId('tariffs')
              }}
            >
              Выбрать тариф
            </a>
          </div>
        </div>

        <ul className="course-stats" aria-label="Курс в цифрах">
          <li className="course-stat course-stat--main">
            <span className="course-stat__value">{stats.topics}</span>
            <span className="course-stat__label">{pluralizeRu(stats.topics, 'тема', 'темы', 'тем')} в четырёх частях: от энергии мышцы до здоровья</span>
          </li>
          <li className="course-stat">
            <span className="course-stat__value">{stats.lessons}</span>
            <span className="course-stat__label">
              {pluralizeRu(stats.lessons, 'урок', 'урока', 'уроков')}, {formatApproxMinutes(stats.durations.mid)} видео
            </span>
          </li>
          <li className="course-stat course-stat--text">
            <Link2 size={26} aria-hidden="true" />
            <span className="course-stat__label">Каждый вывод со ссылкой на исследование</span>
          </li>
        </ul>
      </div>

      <div className="course-wrap">
        <ul className="course-benefits">
          {benefits.map(({ Icon, title, text }) => (
            <li key={title} className="course-benefit">
              <span className="course-benefit__icon"><Icon size={22} aria-hidden="true" /></span>
              <span className="course-benefit__title">{title}</span>
              <span className="course-benefit__text">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </header>
  )
}

/* ---------- Бесплатный урок ---------- */

function FreeBanner({ lesson }) {
  if (!lesson) return null
  return (
    <section className="course-section course-section--tight" aria-labelledby="course-free-title">
      <div className="course-wrap">
        <div className="course-free">
          <div className="course-free__text">
            <p className="course-free__eyebrow">Первый урок бесплатно</p>
            <h2 className="course-free__title" id="course-free-title">{lesson.title}</h2>
            <p className="course-free__meta">Тема {lesson.topic.n}. {lesson.topic.title}{lesson.duration ? ` · ${lesson.duration}` : ''}</p>
            <ul className="course-free__chips">
              <li><Check size={15} aria-hidden="true" /> Без оплаты</li>
              <li><Check size={15} aria-hidden="true" /> Без карты</li>
            </ul>
            <Link className="course-btn course-btn--primary course-btn--lg" to={COURSE_PATHS.free}>
              Смотреть бесплатный урок <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="course-free__visual" aria-hidden="true">
            <PlayerPlaceholder compact />
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- Как устроен урок ---------- */

function LessonMock({ lesson }) {
  return (
    <div className="course-mock" aria-hidden="true">
      <div className="course-mock__bar">
        <span className="course-mock__dots"><i /><i /><i /></span>
        <span className="course-mock__crumb">{lesson ? `Тема ${lesson.topic.n} · Урок ${lesson.id}` : 'Урок'}</span>
      </div>
      <div className="course-mock__body">
        <p className="course-mock__title">{lesson?.title || 'Название урока'}</p>
        <PlayerPlaceholder compact />
        <NotesPlaceholder compact />
      </div>
    </div>
  )
}

function HowItWorks({ lesson }) {
  return (
    <section className="course-section" aria-labelledby="course-how-title">
      <div className="course-wrap">
        <div className="course-heading">
          <p className="course-eyebrow">Как устроен урок</p>
          <h2 className="course-h2" id="course-how-title">Три шага от вопроса <span>до проверенного вывода</span></h2>
        </div>
        <div className="course-how">
          <ol className="course-steps">
            {HOW_IT_WORKS_STEPS.map((step, index) => (
              <li key={step.title} className="course-step">
                <span className="course-step__num" aria-hidden="true">{index + 1}</span>
                <div>
                  <h3 className="course-step__title">{step.title}</h3>
                  <p className="course-step__text">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <LessonMock lesson={lesson} />
        </div>
      </div>
    </section>
  )
}

/* ---------- Программа ---------- */

function TopicCard({ topic, freeLessonId }) {
  const stats = getTopicStats(topic)
  const hasLessons = stats.lessons > 0
  const body = (
    <>
      <TopicCover topic={topic} />
      <span className="course-topic__body">
        <span className="course-topic__title">{topic.title}</span>
        <span className="course-topic__meta">
          {hasLessons ? (
            <>
              <span>{lessonsWord(stats.lessons)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatApproxMinutes(stats.durations.mid)}</span>
            </>
          ) : (
            <span className="course-chip course-chip--soon">скоро</span>
          )}
          <TierChip tier={topic.tier} />
        </span>
      </span>
    </>
  )
  if (!hasLessons) return <li className="course-topic course-topic--soon">{body}</li>
  return (
    <li className="course-topic">
      <details className="course-topic__details">
        <summary className="course-topic__summary">
          {body}
          <ChevronDown className="course-topic__chevron" size={20} aria-hidden="true" />
        </summary>
        <ul className="course-topic__lessons">
          {topic.lessons.map((lesson) => (
            <li key={lesson.id} className="course-topic__lesson">
              <span className="course-topic__lesson-id">{lesson.id}</span>
              <span className="course-topic__lesson-title">{lesson.title}</span>
              {lesson.id === freeLessonId && (
                <Link className="course-chip course-chip--free" to={COURSE_PATHS.free}>бесплатно</Link>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

function Program({ stats, freeLessonId }) {
  const parts = groupTopicsByPart(COURSE_OUTLINE)
  return (
    <section className="course-section" id="program" aria-labelledby="course-program-title">
      <div className="course-wrap">
        <div className="course-heading">
          <p className="course-eyebrow">Программа</p>
          <h2 className="course-h2" id="course-program-title">{topicsWord(stats.topics)} <span>в четырёх частях</span></h2>
          <p className="course-lead">Откройте тему, чтобы увидеть уроки. Темы, которые ещё записываются, отмечены «скоро».</p>
        </div>
        <div className="course-program">
          {parts.map((part, index) => {
            const theme = PART_THEMES[part.n] || PART_THEMES[1]
            const { Icon } = theme
            const lessons = part.topics.flatMap((topic) => topic.lessons)
            const partDurations = getTopicStats({ lessons }).durations
            return (
              <details key={part.n} className="course-part" open={index === 0}>
                <summary className="course-part__summary">
                  <span
                    className="course-part__badge"
                    style={{ '--cov-from': theme.from, '--cov-to': theme.to, '--cov-ink': theme.ink }}
                    aria-hidden="true"
                  >
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                  <span className="course-part__text">
                    <span className="course-part__name">Часть {part.n}. {part.title}</span>
                    <span className="course-part__meta">
                      {topicsWord(part.topics.length)}
                      {lessons.length > 0 ? ` · ${lessonsWord(lessons.length)}, ${formatApproxMinutes(partDurations.mid)} видео` : ' · уроки скоро'}
                    </span>
                  </span>
                  <ChevronDown className="course-part__chevron" size={22} aria-hidden="true" />
                </summary>
                <ul className="course-topics">
                  {part.topics.map((topic) => (
                    <TopicCard key={topic.n} topic={topic} freeLessonId={freeLessonId} />
                  ))}
                </ul>
              </details>
            )
          })}
        </div>
        <p className="course-program__total">
          Всего {lessonsWord(stats.lessons)}, {formatApproxMinutes(stats.durations.mid)} видео.
        </p>
      </div>
    </section>
  )
}

/* ---------- Тарифы ---------- */

function Tariffs({ stats }) {
  const [stubTier, setStubTier] = useState(null)
  return (
    <section className="course-section course-section--cream" id="tariffs" aria-labelledby="course-tariffs-title">
      <div className="course-wrap">
        <div className="course-heading course-heading--center">
          <p className="course-eyebrow">Тарифы</p>
          <h2 className="course-h2" id="course-tariffs-title">Выберите глубину <span>под свою цель</span></h2>
          <p className="course-lead">Оплата разовая: подписки и автопродления нет. Цена первых участников.</p>
        </div>
        <ul className="course-tariffs">
          {TIER_CARDS.map((tier) => {
            const topics = countTopicsForTier(COURSE_OUTLINE, tier.id)
            return (
              <li key={tier.id} className={`course-tariff${tier.recommended ? ' is-recommended' : ''}`}>
                {tier.recommended && <span className="course-tariff__badge">Рекомендуем</span>}
                <h3 className="course-tariff__title">{tier.title}</h3>
                <p className="course-tariff__lead">{tier.lead}</p>
                <div className="course-tariff__price-box">
                  <span className="course-tariff__price-label">Цена первых участников</span>
                  <span className="course-tariff__price">{formatRub(tier.price)}</span>
                  <span className="course-tariff__price-note">разовая оплата</span>
                </div>
                <button
                  type="button"
                  className={`course-btn course-btn--lg course-tariff__buy ${tier.recommended ? 'course-btn--primary' : 'course-btn--dark'}`}
                  onClick={() => setStubTier(tier.id)}
                  aria-describedby={`course-stub-${tier.id}`}
                >
                  Выбрать «{tier.title}»
                </button>
                <p className="course-tariff__stub" id={`course-stub-${tier.id}`} role="status">
                  {stubTier === tier.id ? 'Оплата откроется скоро' : ''}
                </p>
                <div className="course-tariff__group">
                  <h4 className="course-tariff__group-title">Что внутри</h4>
                  <ul>
                    <li><Check size={16} aria-hidden="true" /> {topics} {pluralizeRu(topics, 'тема', 'темы', 'тем')} из {stats.topics}</li>
                    {tier.includesPrev && <li><Check size={16} aria-hidden="true" /> Все темы тарифа «{tier.includesPrev}»</li>}
                  </ul>
                </div>
                <div className="course-tariff__group">
                  <h4 className="course-tariff__group-title">Материалы</h4>
                  <ul>
                    {tier.materials.map((item) => <li key={item}><Check size={16} aria-hidden="true" /> {item}</li>)}
                  </ul>
                </div>
                <div className="course-tariff__group">
                  <h4 className="course-tariff__group-title">Доступ</h4>
                  <ul>
                    <li><Check size={16} aria-hidden="true" /> Разовая оплата</li>
                    <li><Check size={16} aria-hidden="true" /> Без чата и кураторов</li>
                  </ul>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------- Для кого и источник ---------- */

function Audience() {
  return (
    <section className="course-section" aria-labelledby="course-audience-title">
      <div className="course-wrap">
        <div className="course-heading">
          <p className="course-eyebrow">Для кого</p>
          <h2 className="course-h2" id="course-audience-title">Честно о том, <span>что курс даёт и чего нет</span></h2>
        </div>
        <div className="course-audience">
          <div className="course-fit">
            <div className="course-fit__col">
              <h3 className="course-fit__title">Курс подойдёт, если</h3>
              <ul>
                {FOR_WHOM.yes.map((item) => (
                  <li key={item}><span className="course-fit__mark course-fit__mark--yes"><Check size={14} aria-hidden="true" /></span>{item}</li>
                ))}
              </ul>
            </div>
            <div className="course-fit__col">
              <h3 className="course-fit__title">Курс не подойдёт, если</h3>
              <ul>
                {FOR_WHOM.no.map((item) => (
                  <li key={item}><span className="course-fit__mark course-fit__mark--no"><X size={14} aria-hidden="true" /></span>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <figure className="course-source" aria-labelledby="course-source-title">
            <figcaption className="course-source__caption" id="course-source-title">Как выглядит источник в конспекте</figcaption>
            <p className="course-source__topic">{SOURCE_EXAMPLE.topic}</p>
            <p className="course-source__question">{SOURCE_EXAMPLE.question}</p>
            <dl className="course-source__rows">
              <div>
                <dt>Тип работы</dt>
                <dd><a href={SOURCE_EXAMPLE.workUrl} target="_blank" rel="noopener noreferrer">{SOURCE_EXAMPLE.work}</a></dd>
              </div>
              <div>
                <dt>Что показали</dt>
                <dd>{SOURCE_EXAMPLE.found}</dd>
              </div>
              <div className="course-source__limit">
                <dt>Граница вывода</dt>
                <dd>{SOURCE_EXAMPLE.limit}</dd>
              </div>
            </dl>
          </figure>
        </div>
      </div>
    </section>
  )
}

/* ---------- Вопросы и контакты ---------- */

function Faq() {
  return (
    <section className="course-section course-section--cream" aria-labelledby="course-faq-title">
      <div className="course-wrap">
        <div className="course-heading">
          <p className="course-eyebrow">Вопросы</p>
          <h2 className="course-h2" id="course-faq-title">Частые вопросы</h2>
        </div>
        <div className="course-faq">
          {FAQ.map((item) => (
            <details key={item.q} className="course-faq__item">
              <summary className="course-faq__q">
                <span>{item.q}</span>
                <ChevronDown className="course-faq__chevron" size={20} aria-hidden="true" />
              </summary>
              <p className="course-faq__a">{item.a}</p>
            </details>
          ))}
        </div>
        <div className="course-contacts">
          <div>
            <h3 className="course-contacts__title">Остались вопросы?</h3>
            <p className="course-contacts__seller">Продавец: {SELLER_LINE}</p>
          </div>
          <div className="course-contacts__links">
            <a href={`mailto:${SUPPORT_EMAIL}`}><Mail size={18} aria-hidden="true" /> {SUPPORT_EMAIL}</a>
            <a href={SUPPORT_TELEGRAM.href} target="_blank" rel="noopener noreferrer"><Send size={18} aria-hidden="true" /> {SUPPORT_TELEGRAM.label}</a>
            <Link to="/support">Контакты и поддержка</Link>
          </div>
        </div>
        <p className="course-disclaimer">
          Курс содержит разбор исследований. Это не медицинская консультация и не персональные рекомендации.
        </p>
      </div>
    </section>
  )
}

/* ---------- Липкая кнопка ---------- */

// Показывается, когда кнопки первого экрана ушли за верх страницы, и скрывается, когда на экране уже блок тарифов.
function StickyCta() {
  const [visible, setVisible] = useState(false)
  const state = useRef({ hero: true, tariffs: false })

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const update = () => setVisible(!state.current.hero && !state.current.tariffs)
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.id === 'course-hero-actions') state.current.hero = entry.isIntersecting
        if (entry.target.id === 'tariffs') state.current.tariffs = entry.isIntersecting
      }
      update()
    }, { threshold: 0.01 })
    for (const id of ['course-hero-actions', 'tariffs']) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [])

  return (
    <a
      className={`course-sticky${visible ? ' is-visible' : ''}`}
      href="#tariffs"
      tabIndex={visible ? 0 : -1}
      aria-hidden={visible ? undefined : true}
      onClick={(event) => {
        event.preventDefault()
        scrollToId('tariffs')
      }}
    >
      К тарифам
    </a>
  )
}

/* ---------- Страница ---------- */

export default function CoursePage() {
  useMeta({
    title: 'Тело по фактам: курс «Наука о фитнесе»',
    description: 'Курс о том, как тренировки работают в теле: короткие видеоуроки и разбор исследований простым языком.',
    canonical: 'https://restaurantsecret.ru/telo-po-faktam/',
    robots: 'noindex, nofollow',
  })

  const location = useLocation()
  const stats = getCourseStats(COURSE_OUTLINE)
  const freeLesson = findFreeLesson(COURSE_OUTLINE)

  // AppShell прокручивает страницу вверх при переходе, поэтому к якорю идём уже после него.
  useEffect(() => {
    if (!location.hash) return undefined
    const id = location.hash.slice(1)
    const timers = [60, 250].map((delay) => window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    }, delay))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [location.hash])

  return (
    <div className="course-page">
      <Hero stats={stats} tiersAnchor="#tariffs" />
      <FreeBanner lesson={freeLesson} />
      <HowItWorks lesson={freeLesson} />
      <Program stats={stats} freeLessonId={freeLesson?.id} />
      <Tariffs stats={stats} />
      <Audience />
      <Faq />
      <StickyCta />
    </div>
  )
}
