import React, { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { taggedStoreUrl } from '@/lib/appLinks.js'
import { APP_STORE_URL, RUSTORE_URL, trackAnyEatStoreClick } from '@/components/AnyEatLaunchModal'
import {
  ARTICLE_LINKS, ARTICLES_DESCRIPTION, ARTICLES_PATH, ARTICLES_TITLE, articlePath, articleRecipes,
  articles, articlesDate, articleSchema, findArticle, parseArticle,
} from '@/lib/articles'
import './article.css'

const BASE = 'https://restaurantsecret.ru'
const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${articlesDate}T00:00:00Z`))

function Recipe({ recipe }) {
  return (
    <section className="article__recipe">
      <img src={recipe.photo} alt={recipe.title} width="640" height="640" loading="lazy" />
      <div>
        <h3>{recipe.title}</h3>
        <p className="article__meta">{recipe.time} мин · порция {recipe.kcal} ккал · Б {recipe.protein} г · Ж {recipe.fat} г · У {recipe.carbs} г</p>
        <details>
          <summary>Продукты и шаги</summary>
          <p className="article__meta">Порций: {recipe.servings}</p>
          <ul>{recipe.ingredients.map(([name, grams]) => <li key={name}>{name}: {grams} г</li>)}</ul>
          <ol>{recipe.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        </details>
      </div>
    </section>
  )
}

function Block({ block }) {
  if (block.type === 'h2') return <h2>{block.text}</h2>
  if (block.type === 'h3') return <h3>{block.text}</h3>
  if (block.type === 'ul') return <ul>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>
  if (block.type === 'recipe') return <Recipe recipe={articleRecipes[block.id]} />
  if (block.type === 'table') {
    return (
      <div className="article__table">
        <table>
          <thead><tr>{block.head.map((cell) => <th key={cell}>{cell}</th>)}</tr></thead>
          <tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
  return <p className={block.strong ? 'article__strong' : undefined}>{block.text}</p>
}

function AppBlock() {
  const links = [
    { store: 'ios', event: 'appstore', label: 'App Store', url: APP_STORE_URL },
    { store: 'android', event: 'rustore', label: 'Android', url: RUSTORE_URL },
  ]
  return (
    <aside className="article__app">
      <p>Дневник питания, КБЖУ продуктов и меню ресторанов в приложении AnyEat</p>
      {links.map((link) => (
        <a key={link.store} href={taggedStoreUrl({ directUrl: link.url, store: link.store, tag: 'site-article' })} target="_blank" rel="noopener noreferrer" onClick={() => trackAnyEatStoreClick(link.event, 'site-article')}>{link.label}</a>
      ))}
    </aside>
  )
}

export default function Article() {
  const { slug } = useParams()
  const article = slug ? findArticle(slug) : null

  useMeta({
    title: `${article ? article.title : ARTICLES_TITLE} — AnyEat`,
    description: article ? article.description : ARTICLES_DESCRIPTION,
    canonical: `${BASE}${article ? articlePath(article.slug) : ARTICLES_PATH}`,
  })

  useEffect(() => {
    if (!article) return undefined
    const schema = document.getElementById('restaurant-schema') ?? document.createElement('script')
    schema.id = 'restaurant-schema'
    schema.type = 'application/ld+json'
    schema.textContent = JSON.stringify(articleSchema(article))
    document.head.appendChild(schema)
    return () => schema.remove()
  }, [article])

  if (!article) {
    return (
      <main className="article">
        <h1>{ARTICLES_TITLE}</h1>
        <p>{ARTICLES_DESCRIPTION}</p>
        <ul className="article__list">
          {articles.map((item) => (
            <li key={item.slug}><Link to={articlePath(item.slug)}>{item.h1}</Link><p>{item.description}</p></li>
          ))}
        </ul>
      </main>
    )
  }

  const links = [
    ...(ARTICLE_LINKS[article.slug] ?? []),
    ...articles.filter((item) => item.slug !== article.slug).map((item) => ({ label: item.h1, href: articlePath(item.slug) })),
  ]

  return (
    <main className="article">
      <nav className="article__meta" aria-label="Хлебные крошки"><Link to={ARTICLES_PATH}>Статьи</Link></nav>
      <h1>{article.h1}</h1>
      <p className="article__meta">Редакция AnyEat · {date}</p>
      {parseArticle(article.body).map((block, i) => <Block key={i} block={block} />)}
      <AppBlock />
      <h2>Читайте также</h2>
      <ul>{links.map((link) => <li key={link.href}><Link to={link.href}>{link.label}</Link></li>)}</ul>
    </main>
  )
}
