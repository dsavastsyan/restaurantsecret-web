import { cityCountries, wholeTitle } from '@/lib/cityTree'

// Пункты системного списка городов: области и другие страны - группами.
export default function CityOptions({ cities }) {
  const countries = cityCountries(cities)
  return countries.flatMap((country, index) => {
    const single = (entry) => (
      <option key={entry.city.id} value={entry.city.id}>{entry.note ? `${entry.city.name}, ${entry.note}` : entry.city.name}</option>
    )
    const items = country.entries.map((entry) => entry.type === 'city' ? single(entry) : (
      <optgroup key={entry.whole.id} label={entry.name}>
        <option value={entry.whole.id}>{`${entry.name}: ${wholeTitle(entry.name).toLowerCase()}`}</option>
        {entry.cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
      </optgroup>
    ))
    // Первая страна идёт без заголовка: внутри неё уже есть группы областей.
    if (index === 0 || countries.length === 1 || country.entries.some((entry) => entry.type === 'region')) return items
    return [<optgroup key={country.name} label={country.name}>{items}</optgroup>]
  })
}
