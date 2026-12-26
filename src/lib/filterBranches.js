const normalize = (value) => String(value ?? '').toLocaleLowerCase('ru').replaceAll('ё', 'е').trim()

// Поиск по филиалам одной сети: по названию филиала и станции метро
export function filterBranches(locations, query) {
  const needle = normalize(query)
  if (!needle) return locations
  return locations.filter((loc) => normalize(`${loc.branch ?? ''} ${loc.name ?? ''} ${loc.metro ?? ''}`).includes(needle))
}
