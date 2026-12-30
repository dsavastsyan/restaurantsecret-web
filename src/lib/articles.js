// Разбор и адреса статей. Один источник для React-страницы и статического HTML из generate-sitemap.js.
import data from '../data/articles.js'

export const ARTICLES_PATH = '/articles/'
export const ARTICLES_TITLE = 'Статьи о питании и КБЖУ'
export const ARTICLES_DESCRIPTION = 'Завтраки, перекусы, сладости, роллы и фастфуд: что выбрать и сколько это в цифрах.'
export const articles = data.articles
export const articleRecipes = data.recipes
export const articlesDate = data.date
// У статьи может быть своя дата выхода и своя метка ссылок в магазин.
export const articleDate = (article) => article.date ?? data.date
export const articleTag = (article) => article?.tag ?? 'site-article'
export const articlePath = (slug) => `${ARTICLES_PATH}${slug}/`
export const findArticle = (slug) => articles.find((item) => item.slug === slug)

// Внутренние ссылки под статьёй, кроме других статей.
export const ARTICLE_LINKS = {
  'kalorijnost-rollov': [{ label: 'Каталог ресторанов с КБЖУ', href: '/catalog/' }],
  'vkusno-i-tochka-kalorii': [{ label: 'Всё меню «Вкусно и точка» с КБЖУ', href: '/restaurants/vkusno-i-tochka/menu/' }],
}

const cells = (line) => line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())

// Поддерживается ровно то, что есть в статьях: h2, h3, абзацы, списки, таблицы и карточки рецептов.
// Для разборов с картинками: «* » - плитки-оглавление, «## 1. » - раздел с номером, «> » - задание «проверьте»,
// «= » - как это в AnyEat, «+ » - шаги по порядку, {{shot:имя}} - экран приложения.
export const ARTICLE_SHOTS = {
  label: { width: 660, height: 782, alt: 'AnyEat: калории и БЖУ продукта, заполненные по фото этикетки' },
  photo_result: { width: 660, height: 876, alt: 'AnyEat: омлет по фото разложен на продукты с весом' },
  diary: { width: 660, height: 728, alt: 'AnyEat: дневник с остатком калорий, БЖУ и водой' },
  menu: { width: 660, height: 778, alt: 'AnyEat: меню кафе с КБЖУ блюд' },
}
export const shotPath = (id) => `/articles/shots/${id}.webp`

const PREFIXED_LISTS = { '- ': 'ul', '* ': 'checklist', '+ ': 'steps' }
export function parseArticle(body) {
  const blocks = []
  const lines = body.split('\n').map((line) => line.trim())
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line) continue
    const recipe = line.match(/^\{\{recipe:([^}]+)\}\}$/)
    const shot = line.match(/^\{\{shot:([a-z_]+)\}\}$/)
    const numbered = line.match(/^## (\d+)\. (.+)$/)
    const list = PREFIXED_LISTS[line.slice(0, 2)]
    if (shot) blocks.push({ type: 'shot', id: shot[1] })
    else if (recipe) blocks.push({ type: 'recipe', id: recipe[1] })
    else if (line.startsWith('### ')) blocks.push({ type: 'h3', text: line.slice(4) })
    else if (numbered) blocks.push({ type: 'h2', text: numbered[2], num: Number(numbered[1]) })
    else if (line.startsWith('## ')) blocks.push({ type: 'h2', text: line.slice(3) })
    else if (line.startsWith('> ')) blocks.push({ type: 'check', text: line.slice(2) })
    else if (line.startsWith('= ')) blocks.push({ type: 'us', text: line.slice(2) })
    else if (list) {
      const prefix = line.slice(0, 2)
      const items = []
      for (; i < lines.length && lines[i].startsWith(prefix); i += 1) items.push(lines[i].slice(2))
      i -= 1
      blocks.push({ type: list, items })
    } else if (line.startsWith('|')) {
      const rows = []
      for (; i < lines.length && lines[i].startsWith('|'); i += 1) rows.push(cells(lines[i]))
      i -= 1
      blocks.push({ type: 'table', head: rows[0], rows: rows.slice(2) })
    } else blocks.push({ type: 'p', text: line.replace(/^\*\*(.+)\*\*$/, '$1'), strong: /^\*\*.+\*\*$/.test(line) })
  }
  return blocks
}

export const appPromo = data.app

// Блоки статьи со вставкой про приложение в конце каждого раздела.
export function articleBlocks(article) {
  const out = []
  let section = -1
  const close = () => { if (article.promo?.[section]) out.push({ type: 'promo', text: article.promo[section] }) }
  parseArticle(article.body).forEach((block) => {
    if (block.type === 'h2') { close(); section += 1 }
    out.push(block)
  })
  close()
  return out
}

export function articleSchema(article, baseUrl = 'https://restaurantsecret.ru') {
  const url = `${baseUrl}${articlePath(article.slug)}`
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Статьи', item: `${baseUrl}${ARTICLES_PATH}` },
        { '@type': 'ListItem', position: 2, name: article.h1, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.h1,
      description: article.description,
      datePublished: articleDate(article),
      dateModified: articleDate(article),
      author: { '@type': 'Organization', name: 'Редакция AnyEat' },
      mainEntityOfPage: url,
    },
  ]
}
