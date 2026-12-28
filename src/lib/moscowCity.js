// Блок на странице каталога Москвы. Один источник для React-страницы и статического HTML из generate-sitemap.js.
import { HIGH_PROTEIN_MOSCOW_PATH } from './highProteinMoscow.js'
import { PP_MOSCOW_PATH } from './ppMoscow.js'
import { HOME_CHAIN_LINKS } from './homeSeo.js'

export const MOSCOW_BLOCK_TITLE = 'Рестораны Москвы с КБЖУ'
export const MOSCOW_BLOCK_TEXT = 'В каталоге собраны меню ресторанов и кафе Москвы с данными о калориях, белках, жирах и углеводах. Если заведение само публикует КБЖУ, показываем его данные. Если нет, в меню стоит пометка «КБЖУ по составу». Выберите ресторан по кухне или метро либо начните с подборки.'
export const MOSCOW_COLLECTION_LINKS = [
  { label: 'ПП-рестораны Москвы', href: PP_MOSCOW_PATH },
  { label: 'Блюда до 400 ккал с высоким содержанием белка', href: HIGH_PROTEIN_MOSCOW_PATH },
]
export const MOSCOW_CHAIN_LINKS = HOME_CHAIN_LINKS
