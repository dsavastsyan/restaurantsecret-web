// Настройки первой версии курса «Наука о фитнесе» («Тело по фактам»).
// Всё, что придётся менять при запуске, собрано здесь.
import outline from '@/content/course-outline.json'

// Демо личного кабинета: без входа показываем кабинет тарифа «Основы». Сменить на 'polny' или 'maksimum' для проверки.
export const TIER = 'osnovy'

// TODO: подставить ссылку на Telegram-канал, когда он будет готов. Пока ведёт на якорь этой же страницы.
export const TELEGRAM_URL = '#telegram-todo'

export const COURSE_OUTLINE = outline

export const TIER_LABELS = Object.fromEntries(outline.tiers.map((tier) => [tier.id, tier.title]))

// Состав тарифов по решениям 14.12.2026. Число тем берётся из структуры курса.
export const TIER_CARDS = [
  {
    id: 'osnovy',
    title: 'Основы',
    price: 990,
    lead: 'Главные выводы по каждой теме без лишнего.',
    items: ['Блок «Коротко» в каждой теме', 'Список источников'],
  },
  {
    id: 'polny',
    title: 'Полный',
    price: 2490,
    lead: 'Выводы и объяснение, как всё устроено.',
    items: ['Все темы тарифа «Основы»', 'Блок «Как это работает»'],
  },
  {
    id: 'maksimum',
    title: 'Максимум',
    price: 4900,
    lead: 'Вся программа с разбором исследований.',
    items: ['Все темы тарифа «Полный»', 'Блок «Что говорят исследования»', 'Обновления курса'],
  },
]

export function formatRub(value) {
  return `${new Intl.NumberFormat('ru-RU').format(value).replace(/ /g, ' ')} ₽`
}

export function pluralizeRu(count, one, few, many) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}
