// Часть В: осмотр боевой страницы в настоящем браузере. Весь файл выполняется в консоли
// (javascript_tool) СРАЗУ после перехода на страницу и возвращает одну строку с замерами.
// shownAt - когда ушла заставка (мс от начала перехода); если она ушла раньше запуска, это верхняя граница.
await (async () => {
  const splashGone = () => {
    const s = document.getElementById('rs-splash')
    return !s || s.classList.contains('rs-splash--hide') || getComputedStyle(s).display === 'none'
  }
  const wasGone = splashGone()
  while (!splashGone() && performance.now() < 30000) await new Promise((r) => setTimeout(r, 100))
  const shownAt = Math.round(performance.now())
  await new Promise((r) => setTimeout(r, 1500))
  const observe = (type) => new Promise((resolve) => {
    const all = []
    try { new PerformanceObserver((l) => all.push(...l.getEntries())).observe({ type, buffered: true }) } catch {}
    setTimeout(() => resolve(all), 200)
  })
  const nav = performance.getEntriesByType('navigation')[0]
  const res = performance.getEntriesByType('resource')
  const lcp = (await observe('largest-contentful-paint')).pop()
  const cls = (await observe('layout-shift')).filter((e) => !e.hadRecentInput).reduce((s, e) => s + e.value, 0)
  const api = res.filter((e) => /\/api\/|pd\.restaurantsecret|tg\.restaurantsecret/.test(e.name) && !/analytics|sentry/.test(e.name))
  const short = (u) => u.split('?')[0].replace(/^https:\/\//, '')
  const text = document.getElementById('root')?.innerText || ''
  const vw = document.documentElement.clientWidth
  return JSON.stringify({
    path: location.pathname,
    status: nav.responseStatus,
    ttfb: Math.round(nav.responseStart),
    shownAt: wasGone ? `<=${shownAt}` : shownAt,
    lcp: lcp ? Math.round(lcp.startTime) : null,
    cls: Number(cls.toFixed(3)),
    requests: res.length,
    downloadedKb: Math.round(res.reduce((s, e) => s + (e.transferSize || 0), 0) / 1024),
    slowApi: api.filter((e) => e.duration > 1500).map((e) => `${short(e.name)} ${Math.round(e.duration)}`),
    failed: res.filter((e) => e.responseStatus >= 400).map((e) => `${e.responseStatus} ${short(e.name)}`),
    brokenImages: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.getClientRects().length && i.currentSrc).map((i) => short(i.currentSrc)).slice(0, 5),
    sideScroll: document.documentElement.scrollWidth > vw + 1,
    junkText: (text.match(/.{0,20}(\bundefined\b|\bNaN\b|\[object Object\]).{0,20}/g) || []).slice(0, 3),
    h1: document.querySelector('h1')?.innerText.replace(/\n/g, ' ').slice(0, 60) || null,
    textLength: text.length,
    width: vw
  })
})()
