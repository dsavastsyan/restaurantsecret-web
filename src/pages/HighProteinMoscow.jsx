import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import {
  HIGH_PROTEIN_MOSCOW_DESCRIPTION,
  HIGH_PROTEIN_MOSCOW_PATH,
  HIGH_PROTEIN_MOSCOW_TITLE,
  highProteinMoscow,
  highProteinMoscowSchema,
} from '@/lib/highProteinMoscow'
import './high-protein-moscow.css'

const formatDate = (date) => new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${date}T00:00:00Z`))

export default function HighProteinMoscow() {
  useMeta({
    title: `${HIGH_PROTEIN_MOSCOW_TITLE} — RestaurantSecret`,
    description: HIGH_PROTEIN_MOSCOW_DESCRIPTION,
    canonical: `https://restaurantsecret.ru${HIGH_PROTEIN_MOSCOW_PATH}`,
  })

  useEffect(() => {
    const id = 'restaurant-schema'
    const schema = document.getElementById(id) ?? document.createElement('script')
    schema.id = id
    schema.type = 'application/ld+json'
    schema.textContent = JSON.stringify(highProteinMoscowSchema())
    document.head.appendChild(schema)
    return () => schema.remove()
  }, [])

  const { dishes, snapshotDate } = highProteinMoscow
  const restaurantCount = new Set(dishes.map((item) => item.slug)).size

  return (
    <main className="protein-collection">
      <nav className="protein-collection__breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/catalog/">Каталог</Link><span aria-hidden="true">/</span>
        <Link to="/catalog/moskva/">Москва</Link><span aria-hidden="true">/</span>
        <span aria-current="page">Блюда с высоким содержанием белка</span>
      </nav>

      <header className="protein-collection__hero">
        <p className="protein-collection__eyebrow">Подборка по меню ресторанов</p>
        <h1>{HIGH_PROTEIN_MOSCOW_TITLE}</h1>
        <p className="protein-collection__lead">
          {dishes.length} блюд из {restaurantCount} ресторанов Москвы. В подборку вошли позиции,
          у которых в меню указаны не более 400 ккал и не менее 25 г белка на порцию.
          Точные КБЖУ смотрите в меню ресторана.
        </p>
        <p className="protein-collection__date">Срез базы: {formatDate(snapshotDate)}</p>
      </header>

      <section className="protein-collection__method" aria-labelledby="protein-method-title">
        <h2 id="protein-method-title">Как отобрали блюда</h2>
        <p>
          Взяли текущие позиции московских меню с данными на порцию. Оставили блюда с калорийностью
          до 400 ккал включительно и белком от 25 г включительно. Для этой подборки использовали
          меню, сверенные за последние 90 дней, с открытым источником. Неправдоподобные значения
          исключили. Состав и КБЖУ могут измениться: перед заказом проверьте актуальное меню.
        </p>
      </section>

      <section aria-labelledby="protein-list-title">
        <h2 id="protein-list-title">Блюда в подборке</h2>
        <ol className="protein-collection__list">
          {dishes.map((item, index) => (
            <li className="protein-collection__card" key={`${item.slug}-${item.dish}`}>
              <span className="protein-collection__number">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{item.dish}</h3>
                <p className="protein-collection__restaurant">{item.restaurant}</p>
                <p className="protein-collection__checked">Меню сверено {formatDate(item.capturedAt)}</p>
                <div className="protein-collection__links">
                  <Link to={`/restaurants/${item.slug}/menu/`}>Открыть меню</Link>
                  <a href={item.source} target="_blank" rel="noopener noreferrer">Источник меню</a>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <p className="protein-collection__byline">Автор: Редакция RestaurantSecret</p>
    </main>
  )
}
