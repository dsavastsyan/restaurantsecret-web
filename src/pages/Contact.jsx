import React from 'react'
import { useMeta } from '@/lib/useMeta'

const contacts = [
  {
    label: 'Общие вопросы',
    value: 'info@restaurantsecret.ru',
    href: 'mailto:info@restaurantsecret.ru',
  },
  {
    label: 'Техподдержка',
    value: 'support@restaurantsecret.ru',
    href: 'mailto:support@restaurantsecret.ru',
  },
  {
    label: 'Партнёрства/СМИ',
    value: 'partners@restaurantsecret.ru',
    href: 'mailto:partners@restaurantsecret.ru',
  },
  {
    label: 'Юридические вопросы/претензии',
    value: 'legal@restaurantsecret.ru',
    href: 'mailto:legal@restaurantsecret.ru',
  },
  {
    label: 'Обратная связь',
    value: 'feedback@restaurantsecret.ru',
    href: 'mailto:feedback@restaurantsecret.ru',
  },
  {
    label: 'Поддержка в Telegram',
    value: '@RestSecretSupport_bot',
    href: 'http://t.me/RestSecretSupport_bot',
    showCta: true,
  },
]

export default function Contact() {
  useMeta({
    title: 'Поддержка сайта и приложения AnyEat',
    description: 'Контакты и реквизиты AnyEat. Поддержка по подписке и общие вопросы.',
    canonical: 'https://restaurantsecret.ru/support/',
  })

  return (
    <main className="contact-page">
      <section className="contact-hero" aria-labelledby="support-title">
        <div className="container contact-hero__inner">
          <h1 className="contact-hero__title" id="support-title">
            Поддержка сайта и приложения AnyEat
          </h1>
        </div>
      </section>

      <div className="container contact-layout">
        <section className="contact-card">
          <header className="contact-card__header">
            <p className="contact-card__eyebrow">Сведения об исполнителе</p>
            <h2 className="contact-card__title">Официальные данные</h2>
          </header>

          <dl className="contact-details" aria-label="Реквизиты исполнителя">
            <div className="contact-details__row">
              <dt>Исполнитель услуг</dt>
              <dd>Савастьян Дарья</dd>
            </div>
            <div className="contact-details__row">
              <dt>Статус</dt>
              <dd>физическое лицо, применяющее специальный налоговый режим «Налог на профессиональный доход» (самозанятый)</dd>
            </div>
            <div className="contact-details__row">
              <dt>ИНН</dt>
              <dd>771007750946</dd>
            </div>
            <div className="contact-details__row">
              <dt>Место осуществления деятельности</dt>
              <dd>г. Москва, Российская Федерация</dd>
            </div>
          </dl>

          <div className="contact-note">
            Статус плательщика НПД можно проверить по ИНН через официальный сервис ФНС России
            {' '}
            <a href="https://npd.nalog.ru/check-status/" target="_blank" rel="noreferrer">
              Проверить статус налогоплательщика налога на профессиональный доход
            </a>
            .
          </div>
        </section>

        <section className="contact-card contact-card--accent">
          <header className="contact-card__header">
            <p className="contact-card__eyebrow">Нужна помощь?</p>
            <h2 className="contact-card__title">Свяжитесь удобным способом</h2>
            <p className="contact-card__hint">
              Поделитесь деталями запроса — это ускорит решение.
            </p>
          </header>

          <ul className="contact-list" aria-label="Каналы связи">
            {contacts.map((item) => (
              <li key={item.value} className="contact-list__item">
                <div className="contact-list__body">
                  <p className="contact-list__label">{item.label}</p>
                  <a className="contact-list__value" href={item.href} target="_blank" rel="noreferrer">
                    {item.value}
                  </a>
                </div>
                {item.showCta ? (
                  <a className="contact-list__cta" href={item.href} target="_blank" rel="noreferrer">
                    Написать
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
