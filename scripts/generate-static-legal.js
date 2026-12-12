// Prerenders /legal/ and /privacy/ into finished HTML documents (no scripts).
// Runs after `vite build` because it needs the hashed stylesheet names from
// dist/index.html. The SPA routes stay in place for in-app navigation.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

import { extractStylesheets, renderStaticLegalDocument } from './lib/static-legal-page.js'

const distDir = resolve('dist')

const PAGES = [
  {
    path: '/legal/',
    dir: 'legal',
    module: '/src/pages/Legal.jsx',
    title: 'Пользовательское соглашение — RestaurantSecret',
    description: 'Пользовательское соглашение (оферта) сервиса RestaurantSecret',
  },
  {
    path: '/privacy/',
    dir: 'privacy',
    module: '/src/pages/Privacy.jsx',
    title: 'Политика конфиденциальности — RestaurantSecret',
    description: 'Политика конфиденциальности сервиса RestaurantSecret',
  },
]

const indexHtml = await readFile(resolve(distDir, 'index.html'), 'utf8')
const stylesheets = extractStylesheets(indexHtml)
if (stylesheets.length === 0) {
  throw new Error('dist/index.html has no /assets/*.css stylesheet; run `vite build` first')
}

// Vite compiles the JSX pages for Node; nothing is bound to a port.
const vite = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true },
})

try {
  for (const page of PAGES) {
    const { default: Page } = await vite.ssrLoadModule(page.module)
    const bodyHtml = renderToStaticMarkup(React.createElement(Page))
    const html = renderStaticLegalDocument({ ...page, bodyHtml, stylesheets })
    const outDir = resolve(distDir, page.dir)
    await mkdir(outDir, { recursive: true })
    await writeFile(resolve(outDir, 'index.html'), html)
  }
} finally {
  await vite.close()
}

console.log(`Generated ${PAGES.length} static legal pages`)
