import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Link, useParams } from 'react-router-dom'
import { useMeta } from '@/lib/useMeta'
import { taggedStoreUrl } from '@/lib/appLinks.js'
import { PD_API_BASE } from '@/config/api.js'
import { APP_STORE_URL, RUSTORE_URL, trackAnyEatStoreClick } from '@/components/AnyEatLaunchModal'
import {
  ARTICLE_LINKS, ARTICLES_DESCRIPTION, ARTICLES_PATH, ARTICLES_TITLE, articlePath, articleRecipes,
  appPromo, articleBlocks, articleDate, articles, articleSchema, articleTag, findArticle,
  ARTICLE_SHOTS, shotPath,
} from '@/lib/articles'
import './article.css'

const BASE = 'https://restaurantsecret.ru'
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

const storeUrl = (store, tag) => taggedStoreUrl({ directUrl: store === 'ios' ? APP_STORE_URL : RUSTORE_URL, store, tag })
const track = (event, tag) => () => trackAnyEatStoreClick(event, tag)

function Recipe({ recipe }) {
  return (
    <section className="article__recipe">
      <img src={recipe.photo} alt={recipe.title} width="640" height="640" loading="lazy" />
      <div className="article__recipe-body">
        <h3>{recipe.title}</h3>
        <ul className="article__chips">
          <li>{recipe.time} мин</li>
          <li><b>{recipe.kcal}</b> ккал</li>
          <li>Б {recipe.protein} г</li>
          <li>Ж {recipe.fat} г</li>
          <li>У {recipe.carbs} г</li>
        </ul>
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

function Promo({ text, tag }) {
  return (
    <aside className="article__promo">
      <p>{text}</p>
      <a href={storeUrl('ios', tag)} target="_blank" rel="noopener noreferrer" onClick={track('appstore', tag)}>{appPromo.cta} →</a>
    </aside>
  )
}

function Cover({ cover, title, inList = false }) {
  // Обложка только для списка статей: на самой странице первыми идут плитки с признаками.
  if (cover.listImage) return inList ? <div className="article__cover article__cover--screen"><img src={cover.listImage} alt={title} /></div> : null
  if (cover.photos) {
    return (
      <div className="article__cover article__cover--photos">
        {cover.photos.map((src, i) => <img key={src} src={src} alt={i === 0 ? title : ''} width="640" height="640" />)}
      </div>
    )
  }
  return (
    <div className="article__cover article__cover--stats">
      {cover.stats.map(([name, kcal]) => <p key={name}><b>{kcal}</b><span>ккал</span>{name}</p>)}
    </div>
  )
}

function Block({ block, tag }) {
  if (block.type === 'checklist') {
    return <ol className="article__checklist">{block.items.map((item, i) => <li key={item}><a href={`#p${i + 1}`}><b>{i + 1}</b>{item}</a></li>)}</ol>
  }
  if (block.type === 'check') return <div className="article__check"><strong>Проверьте за минуту</strong><p>{block.text}</p></div>
  if (block.type === 'us') return <div className="article__us"><strong>В AnyEat</strong><p>{block.text}</p></div>
  if (block.type === 'steps') return <ol className="article__steps">{block.items.map((item) => <li key={item}>{item}</li>)}</ol>
  if (block.type === 'shot') {
    const shot = ARTICLE_SHOTS[block.id]
    return <figure className="article__shot"><img src={shotPath(block.id)} alt={shot.alt} width={shot.width} height={shot.height} loading="lazy" /></figure>
  }
  if (block.type === 'h2' && block.num) return <h2 className="article__numbered" id={`p${block.num}`}><b>{block.num}</b>{block.text}</h2>
  if (block.type === 'h2') return <h2>{block.text}</h2>
  if (block.type === 'h3') return <h3>{block.text}</h3>
  if (block.type === 'ul') return <ul>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>
  if (block.type === 'promo') return <Promo text={block.text} tag={tag} />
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

function AppBlock({ tag, title = appPromo.title, text = appPromo.text }) {
  const [qr, setQr] = useState('')
  useEffect(() => {
    QRCode.toDataURL(`${PD_API_BASE}/go/${tag}`, { margin: 1, width: 240 }).then(setQr).catch(() => setQr(''))
  }, [tag])
  return (
    <aside className="article__app">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="article__stores">
          <a href={storeUrl('ios', tag)} target="_blank" rel="noopener noreferrer" onClick={track('appstore', tag)}>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M16.4 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.9-.8-3.1-.8-1.6 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3.1.7c1.3 0 2.1-1.1 2.9-2.3.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.6-1-2.6-3.7zM14.1 5.8c.6-.8 1.1-1.9.9-3-1 0-2.1.6-2.8 1.4-.6.7-1.1 1.8-1 2.9 1.1.1 2.2-.5 2.9-1.3z" /></svg>
            <span><small>Загрузить в</small>App Store</span>
          </a>
          <a href={storeUrl('android', tag)} target="_blank" rel="noopener noreferrer" onClick={track('rustore', tag)}>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m-5-5 5 5 5-5M5 20h14" /></svg>
            <span><small>Скачать APK</small>Android</span>
          </a>
        </div>
      </div>
      {qr && <img className="article__qr" src={qr} alt="QR-код для установки AnyEat" width="120" height="120" />}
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
            <li key={item.slug}>
              <Link to={articlePath(item.slug)}>
                <Cover cover={item.cover} title={item.h1} inList />
                <strong>{item.h1}</strong>
              </Link>
              <p>{item.description}</p>
            </li>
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
      <p className="article__meta">Редакция AnyEat · {dateFormat.format(new Date(`${articleDate(article)}T00:00:00Z`))}</p>
      <Cover cover={article.cover} title={article.h1} />
      {articleBlocks(article).map((block, i) => <Block key={i} block={block} tag={articleTag(article)} />)}
      <AppBlock tag={articleTag(article)} {...article.app} />
      <h2>Читайте также</h2>
      <ul>{links.map((link) => <li key={link.href}><Link to={link.href}>{link.label}</Link></li>)}</ul>
    </main>
  )
}
