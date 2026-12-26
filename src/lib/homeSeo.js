// Тексты и ссылки главной для поиска. Один источник для React-страницы и статического HTML из generate-sitemap.js.
export const HOME_TITLE = 'КБЖУ блюд в ресторанах: калорийность меню — AnyEat'
export const HOME_DESCRIPTION = 'Калорийность, белки, жиры и углеводы блюд в ресторанах Москвы, Петербурга и других городов. Найдите блюдо под свою норму'
export const HOME_BLOCK_TITLE = 'Калорийность и КБЖУ ресторанных блюд'
export const HOME_BLOCK_TEXT = 'Здесь вы найдёте данные о калорийности, белках, жирах и углеводах блюд из меню ресторанов и кафе. Найдите заведение, посмотрите КБЖУ ресторанных блюд и выберите блюдо с учётом вашей нормы.'

// Крупнейшие по числу точек сети каталога (снимок 26.12.2026)
export const HOME_CHAIN_LINKS = [
  ['Вкусно — и точка', 'vkusno-i-tochka'],
  ['Rostic’s', 'rostic-s'],
  ['One Price Coffee', 'one-price-coffee'],
  ['Додо Пицца', 'dodo-pitstsa'],
  ['Теремок', 'teremok'],
  ['Шоколадница', 'shokoladnitsa'],
  ['Крошка Картошка', 'kroshka-kartoshka'],
  ['Cofix', 'cofix'],
].map(([label, slug]) => ({ label, href: `/restaurants/${slug}/menu/` }))

export const HOME_CITY_LINKS = [
  ['Москва', 'moskva'],
  ['Санкт-Петербург', 'sankt-peterburg'],
  ['Казань', 'kazan'],
  ['Новосибирск', 'novosibirsk'],
  ['Екатеринбург', 'ekaterinburg'],
  ['Краснодар', 'krasnodar'],
  ['Красноярск', 'krasnoyarsk'],
  ['Алматы', 'almaty'],
].map(([label, slug]) => ({ label, href: `/catalog/${slug}/` }))
