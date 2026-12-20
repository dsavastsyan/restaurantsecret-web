import data from '../data/highProteinMoscow.js'

export const HIGH_PROTEIN_MOSCOW_PATH = '/collections/high-protein-moscow/'
export const HIGH_PROTEIN_MOSCOW_TITLE = 'Блюда с высоким содержанием белка до 400 ккал в Москве'
export const HIGH_PROTEIN_MOSCOW_DESCRIPTION = '20 блюд из 11 ресторанов Москвы: не более 400 ккал и не менее 25 г белка на порцию. Критерий отбора, источники меню и дата данных.'
export const highProteinMoscow = data

export function highProteinMoscowSchema(baseUrl = 'https://restaurantsecret.ru') {
  const url = `${baseUrl}${HIGH_PROTEIN_MOSCOW_PATH}`
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Каталог', item: `${baseUrl}/catalog/` },
        { '@type': 'ListItem', position: 2, name: 'Москва', item: `${baseUrl}/catalog/moskva/` },
        { '@type': 'ListItem', position: 3, name: HIGH_PROTEIN_MOSCOW_TITLE, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: HIGH_PROTEIN_MOSCOW_TITLE,
      numberOfItems: data.dishes.length,
      itemListElement: data.dishes.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: `${item.dish} — ${item.restaurant}`,
        url: `${baseUrl}/restaurants/${item.slug}/menu/`,
      })),
    },
  ]
}
