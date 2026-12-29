import data from '../data/ppMoscow.js'

export const PP_MOSCOW_PATH = '/collections/pp-restaurants-moscow/'
export const PP_MOSCOW_TITLE = 'ПП-рестораны Москвы: где выбрать блюда до 500 ккал с белком от 20 г'
export const PP_MOSCOW_DESCRIPTION = `${data.restaurants.length} ресторанов Москвы с блюдами до 500 ккал и белком от 20 г: что заказать в каждом, калории и БЖУ из меню самих ресторанов.`
export const PP_MOSCOW_LEAD = 'Обед вне дома не обязательно сводится к салату без заправки. В этих московских ресторанах можно сытно поесть, получить белок и уложиться в 500\u00a0ккал: от сырников и ухи до стейка из тунца и раков.'
export const ppMoscow = data

export function ppMoscowSchema(baseUrl = 'https://restaurantsecret.ru') {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Каталог', item: `${baseUrl}/catalog/` },
        { '@type': 'ListItem', position: 2, name: 'Москва', item: `${baseUrl}/catalog/moskva/` },
        { '@type': 'ListItem', position: 3, name: PP_MOSCOW_TITLE, item: `${baseUrl}${PP_MOSCOW_PATH}` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: PP_MOSCOW_TITLE,
      numberOfItems: data.restaurants.length,
      itemListElement: data.restaurants.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.restaurant,
        url: `${baseUrl}/restaurants/${item.slug}/menu/`,
      })),
    },
  ]
}
