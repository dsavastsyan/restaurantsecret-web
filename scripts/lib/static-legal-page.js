// Standalone HTML document for the legal pages (/legal/, /privacy/).
//
// These pages are plain text. Serving them as a finished document means a
// visitor needs one HTML file and one stylesheet, instead of the SPA shell,
// the 350 KB bundle and about twenty lazy chunks. It also has no script, so it
// is safe to serve without the Anubis clearance cookie: nothing on the page can
// call the gated catalog API, and every link out of it is a full page load that
// goes through the gateway as usual.

const ORIGIN = 'https://restaurantsecret.ru'

const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=DM+Serif+Display:ital@0;1&display=swap'

const NAV_LINKS = [
  { href: '/catalog/', label: 'Рестораны' },
  { href: '/how-it-works', label: 'Как это работает' },
  { href: '/tariffs', label: 'Тарифы' },
]

const FOOTER_LINKS = [
  { href: '/legal/', label: 'Пользовательское соглашение' },
  { href: '/privacy/', label: 'Политика конфиденциальности' },
  { href: '/support', label: 'Поддержка' },
]

const INLINE_CSS = `
.sl-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;max-width:960px;margin:0 auto;padding:16px}
.sl-brand{font:400 22px/1.2 'DM Serif Display',Georgia,serif;color:inherit;text-decoration:none}
.sl-nav{display:flex;flex-wrap:wrap;gap:8px 20px}
.sl-nav a,.sl-footer a{color:inherit;text-decoration:none;font:500 14px/1.4 Inter,ui-sans-serif,system-ui,sans-serif}
.sl-nav a:hover,.sl-footer a:hover{text-decoration:underline}
.sl-footer{display:flex;flex-wrap:wrap;gap:8px 24px;max-width:960px;margin:0 auto;padding:24px 16px 40px;border-top:1px solid #e5e7eb}
body{margin:0}
`.trim()

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const renderLinks = (links) =>
  links.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join('')

export function extractStylesheets(indexHtml) {
  const hrefs = []
  for (const match of indexHtml.matchAll(/<link\b[^>]*>/g)) {
    const tag = match[0]
    if (!/\brel="stylesheet"/.test(tag)) continue
    const href = /\bhref="(\/assets\/[^"]+\.css)"/.exec(tag)
    if (href) hrefs.push(href[1])
  }
  return hrefs
}

export function renderStaticLegalDocument({ title, description, path, bodyHtml, stylesheets }) {
  const canonical = `${ORIGIN}${path}`
  const css = stylesheets
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}" />`)
    .join('\n    ')

  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#f6f8fb" />
    ${css}
    <link rel="stylesheet" href="${FONTS_HREF}" media="print" onload="this.media='all'" />
    <style>${INLINE_CSS}</style>
  </head>
  <body>
    <header class="sl-header">
      <a class="sl-brand" href="/">RestaurantSecret</a>
      <nav class="sl-nav" aria-label="Основная навигация">${renderLinks(NAV_LINKS)}</nav>
    </header>
    ${bodyHtml}
    <footer class="sl-footer">${renderLinks(FOOTER_LINKS)}</footer>
  </body>
</html>
`
}
