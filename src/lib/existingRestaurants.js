// Что из набранного в заявке уже есть в каталоге. Совпадения считает поиск на сервере
// (он же понимает «серф кофе» → Surf coffee), здесь только ссылки и склейка повторов.
export const MIN_HINT_QUERY = 3
const MAX_HINTS = 3

/** Сервер сравнивает город посимвольно, а в форме его часто пишут со строчной. */
export function normalizeHintCity(value) {
  const city = String(value || '').trim()
  return city ? city.charAt(0).toUpperCase() + city.slice(1) : ''
}

export function existingRestaurantLinks(restaurants, city = '') {
  const links = new Map()
  for (const item of restaurants || []) {
    const slug = item?.chainSlug || item?.slug
    if (!slug || !item.name) continue
    const href = item.chainSlug
      ? `/restaurants/${slug}/${city ? `?city=${encodeURIComponent(city)}` : ''}`
      : `/restaurants/${slug}/menu/`
    if (!links.has(href)) links.set(href, { href, name: item.chainName || item.name })
    if (links.size === MAX_HINTS) break
  }
  return Array.from(links.values())
}
