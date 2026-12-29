import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { PP_MOSCOW_DESCRIPTION, PP_MOSCOW_LEAD, PP_MOSCOW_PATH, PP_MOSCOW_TITLE, ppMoscow, ppMoscowSchema } from '@/lib/ppMoscow'
import './pp-moscow.css'

const MACROS = [['proteins', 'Б', 4], ['fats', 'Ж', 9], ['carbs', 'У', 4]]

function Dish({ dish }) {
  const total = MACROS.reduce((sum, [key, , factor]) => sum + dish[key] * factor, 0) || 1
  const protein = (dish.proteins * 4 * 100) / total
  const fat = protein + (dish.fats * 9 * 100) / total

  return (
    <li className="pp-dish">
      <span className="pp-dish__ring" style={{ '--p': `${protein}%`, '--f': `${fat}%` }}>
        <span>{dish.kcal}</span>
      </span>
      <div>
        <p className="pp-dish__name">{dish.name}</p>
        <p className="pp-dish__macros">
          {MACROS.map(([key, label]) => (
            <span className={`pp-dish__macro pp-dish__macro--${key}`} key={key}>{label} {dish[key]} г</span>
          ))}
        </p>
      </div>
    </li>
  )
}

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

  return (
    <main className="pp-moscow">
      <nav className="pp-moscow__breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/catalog/">Каталог</Link><span aria-hidden="true">/</span>
        <Link to="/catalog/moskva/">Москва</Link>
      </nav>

      <header className="pp-moscow__hero">
        <h1>ПП-рестораны Москвы</h1>
        <p>{PP_MOSCOW_LEAD}</p>
      </header>

      <ol className="pp-moscow__list">
        {ppMoscow.restaurants.map((item) => (
          <li className="pp-card" key={item.slug}>
            <h2>{item.restaurant}</h2>
            <p className="pp-card__note">{item.note}</p>
            <ul className="pp-card__dishes">
              {item.dishes.map((dish) => <Dish dish={dish} key={dish.name} />)}
            </ul>
            <Link className="pp-card__menu" to={`/restaurants/${item.slug}/menu/`}>
              <span>Всё меню, подходящих блюд: {item.lean}</span><span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ol>

      <p className="pp-moscow__source">КБЖУ от самих ресторанов, обновлено в декабре 2026</p>
    </main>
  )
}
