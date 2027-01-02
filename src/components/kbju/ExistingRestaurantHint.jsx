import { useEffect, useState } from 'react'

import { searchFull } from '@/lib/api'
import { MIN_HINT_QUERY, existingRestaurantLinks, normalizeHintCity } from '@/lib/existingRestaurants'
import { analytics } from '@/services/analytics'

import copy from './copy.ru.json'
import './kbju.css'

// Подсказка под полем «Ресторан» в заявках: часть людей просит добавить то, что уже есть.
export default function ExistingRestaurantHint({ name, city, source }) {
  const [links, setLinks] = useState([])

  useEffect(() => {
    setLinks([])
    const query = name.trim()
    if (query.length < MIN_HINT_QUERY) return undefined

    let cancelled = false
    const timer = setTimeout(async () => {
      const hintCity = normalizeHintCity(city)
      try {
        const response = await searchFull(query, hintCity || undefined)
        if (!cancelled) setLinks(existingRestaurantLinks(response?.restaurants, hintCity))
      } catch {
        // Подсказка необязательна: заявка отправляется и без неё
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [name, city])

  if (!links.length) return null

  return (
    <p className="kbju-existing" role="status">
      {copy.existing_title}{' '}
      {links.map((link, index) => (
        <span key={link.href}>
          {index > 0 && ', '}
          <a href={link.href} onClick={() => analytics.track('kbju_existing_hint_clicked', { source })}>
            {link.name}
          </a>
        </span>
      ))}
    </p>
  )
}
