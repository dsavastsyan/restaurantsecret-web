import { useMemo, useState } from 'react'
import { REGION_PREFIX, cityCountries, wholeTitle } from '@/lib/cityTree'

// Список городов для окна «Выберите город»: страны, области раскрываются до городов.
export default function CityList({ cities, selected, onSelect }) {
  const countries = useMemo(() => cityCountries(cities), [cities])
  const [open, setOpen] = useState(() => {
    if (selected.startsWith(REGION_PREFIX)) return selected.slice(REGION_PREFIX.length)
    return cities.find((item) => item.id === selected)?.region || null
  })

  const option = (id, label, note, child) => (
    <button
      key={id}
      type="button"
      className={`${id === selected ? 'is-selected' : ''}${child ? ' is-child' : ''}`}
      onClick={() => onSelect(id)}
    >
      <span>{label}{note && <small>{note}</small>}</span>
      {id === selected && <span aria-hidden="true">✓</span>}
    </button>
  )

  return countries.map((country) => (
    <div key={country.name} className="landing-warm__city-group">
      {countries.length > 1 && <h3>{country.name}</h3>}
      {country.entries.map((entry) => entry.type === 'city'
        ? option(entry.city.id, entry.city.name, entry.note)
        : (
          <div key={entry.whole.id} className="landing-warm__city-group">
            <button type="button" aria-expanded={open === entry.name} onClick={() => setOpen(open === entry.name ? null : entry.name)}>
              <span>{entry.name}</span>
              <span aria-hidden="true">{open === entry.name ? '▴' : '▾'}</span>
            </button>
            {open === entry.name && (
              <>
                {option(entry.whole.id, wholeTitle(entry.name), null, true)}
                {entry.cities.map((city) => option(city.id, city.name, null, true))}
              </>
            )}
          </div>
        ))}
    </div>
  ))
}
