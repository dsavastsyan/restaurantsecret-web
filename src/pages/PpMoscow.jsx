import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { PP_MOSCOW_DESCRIPTION, PP_MOSCOW_PATH, PP_MOSCOW_TITLE, ppMoscow, ppMoscowSchema } from '@/lib/ppMoscow'
import './high-protein-moscow.css'

const formatDate = (date) => new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${date}T00:00:00Z`))

export default function PpMoscow() {
  useMeta({
    title: `${PP_MOSCOW_TITLE} — AnyEat`,
    description: PP_MOSCOW_DESCRIPTION,
    canonical: `https://restaurantsecret.ru${PP_MOSCOW_PATH}`,
  })

  useEffect(() => {
    const id = 'restaurant-schema'
    const schema = document.getElementById(id) ?? document.createElement('script')
    schema.id = id
    schema.type = 'application/ld+json'
    schema.textContent = JSON.stringify(ppMoscowSchema())
    document.head.appendChild(schema)
    return () => schema.remove()
  }, [])

  const { restaurants, snapshotDate } = ppMoscow

  return (
    <main className="protein-collection">
      <nav className="protein-collection__breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/catalog/">Каталог</Link><span aria-hidden="true">/</span>
        <Link to="/catalog/moskva/">Москва</Link><span aria-hidden="true">/</span>
        <span aria-current="page">ПП-рестораны</span>
      </nav>

      <header className="protein-collection__hero">
        <p className="protein-collection__eyebrow">Подборка по меню ресторанов</p>
        <h1>{PP_MOSCOW_TITLE}</h1>
        <p className="protein-collection__lead">
          {restaurants.length} ресторанов Москвы, в меню которых есть не менее 15 блюд
          на 150-500 ккал с белком от 20 г на порцию.
        </p>
        <p className="protein-collection__date">Срез базы: {formatDate(snapshotDate)}</p>
      </header>

      <section className="protein-collection__method" aria-labelledby="pp-method-title">
        <h2 id="pp-method-title">Как отобрали рестораны</h2>
        <p>
          Учитывали только данные КБЖУ на порцию из меню, которые заведение само опубликовало
          или прислало и которые мы сверили за последние 90 дней. Учитывали блюда, но не напитки.
          Выше в списке рестораны с большей долей подходящих блюд в меню с такими данными.
          Значения, где белок, жиры и углеводы не сходятся с калориями или весом порции, не учитывали,
          а заведения, где таких значений много, в подборку не взяли. Фастфуд тоже не включали. Это отбор по калориям и белку, а не медицинская
          рекомендация: перед заказом проверьте актуальное меню.
        </p>
      </section>

      <section aria-labelledby="pp-list-title">
        <h2 id="pp-list-title">Рестораны в подборке</h2>
        <ol className="protein-collection__list">
          {restaurants.map((item, index) => (
            <li className="protein-collection__card" key={item.slug}>
              <span className="protein-collection__number">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{item.restaurant}</h3>
                <p className="protein-collection__restaurant">
                  Подходящих блюд: {item.lean} из {item.total}
                </p>
                <p className="protein-collection__checked">
                  Например: {item.examples.join(' · ')}
                </p>
                <p className="protein-collection__checked">Меню сверено {formatDate(item.capturedAt)}</p>
                <div className="protein-collection__links">
                  <Link to={`/restaurants/${item.slug}/menu/`}>Открыть меню</Link>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <p className="protein-collection__byline">Автор: Редакция AnyEat</p>
    </main>
  )
}
