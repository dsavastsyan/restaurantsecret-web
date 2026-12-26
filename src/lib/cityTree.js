// Выбор города по странам и областям: тот же порядок, что в приложениях (CityTree.swift).
// Страну и область присылает сервер (/cities); «вся область» уходит как city=region:<область>.
export const REGION_PREFIX = 'region:'
const RUSSIA = 'Россия'
const PINNED = ['Москва', 'Московская область', 'Санкт-Петербург', 'Ленинградская область']

const byName = (a, b) => a.localeCompare(b, 'ru', { sensitivity: 'base' })

export const cityLabel = (city) => String(city || '').startsWith(REGION_PREFIX)
  ? String(city).slice(REGION_PREFIX.length)
  : String(city || '')

export function wholeTitle(region) {
  if (region.endsWith('область')) return 'Вся область'
  if (region.endsWith('край')) return 'Весь край'
  if (region.endsWith('округ') || region === 'Югра') return 'Весь округ'
  if (region === 'Крым') return 'Весь Крым'
  return 'Вся республика'
}

function wholeRegion(region, members) {
  const points = members.map((item) => item.center).filter(Boolean)
  const whole = {
    id: `${REGION_PREFIX}${region}`,
    name: region,
    country: members[0]?.country,
    region,
    restaurantCount: members.reduce((sum, item) => sum + (item.restaurantCount || 0), 0),
    bounds: null,
  }
  if (!points.length) return whole
  const lats = points.map((point) => point.lat)
  const lons = points.map((point) => point.lon)
  const bounds = { south: Math.min(...lats), north: Math.max(...lats), west: Math.min(...lons), east: Math.max(...lons) }
  const center = { lat: (bounds.south + bounds.north) / 2, lon: (bounds.west + bounds.east) / 2 }
  const span = Math.max(bounds.north - bounds.south, bounds.east - bounds.west, 0.3)
  return { ...whole, bounds, center, searchCenter: center, recommendedZoom: Math.max(5, Math.min(10, Math.round(Math.log2(360 / span)))) }
}

// [{ name, entries: [{ type: 'city', city, note } | { type: 'region', name, whole, cities }] }]
export function cityCountries(cities) {
  const countries = new Map()
  for (const city of cities) {
    const country = city.country || RUSSIA
    if (!countries.has(country)) countries.set(country, [])
    countries.get(country).push(city)
  }
  const townCount = (members) => members.filter((item) => item.name !== item.region).length
  return [...countries.entries()]
    .sort(([a, left], [b, right]) => townCount(right) - townCount(left) || byName(a, b))
    .map(([name, members]) => {
      const regions = new Map()
      const entries = []
      for (const city of members) {
        if (!city.region) entries.push({ type: 'city', city, note: null })
        else regions.set(city.region, [...(regions.get(city.region) || []), city])
      }
      for (const [region, inside] of regions) {
        if (inside.length === 1) {
          entries.push({ type: 'city', city: inside[0], note: inside[0].name === region ? null : region })
        } else {
          entries.push({
            type: 'region',
            name: region,
            whole: wholeRegion(region, inside),
            cities: inside.filter((item) => item.name !== region).sort((a, b) => byName(a.name, b.name)),
          })
        }
      }
      const title = (entry) => (entry.type === 'region' ? entry.name : entry.city.name)
      const rank = (entry) => {
        const index = PINNED.indexOf(entry.type === 'region' ? entry.name : entry.note || entry.city.name)
        return index === -1 ? PINNED.length : index
      }
      entries.sort((a, b) => rank(a) - rank(b) || byName(title(a), title(b)))
      return { name, entries }
    })
}

export const wholeRegions = (cities) => cityCountries(cities)
  .flatMap((country) => country.entries)
  .filter((entry) => entry.type === 'region')
  .map((entry) => entry.whole)
