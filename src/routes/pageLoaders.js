// Код главных страниц сайта. Router подключает их через React.lazy, а main.jsx
// начинает скачивать код открытой страницы сразу, не дожидаясь настроек и города.
export const loadLanding = () => import('../pages/Landing.jsx')
export const loadCatalog = () => import('../pages/Catalog.jsx')
export const loadMenu = () => import('../pages/Menu.jsx')
export const loadChainHub = () => import('../pages/ChainHub.jsx')
export const loadSearch = () => import('../pages/Search.jsx')
export const loadTariffs = () => import('../pages/Tariffs.jsx')

const ROUTES = [
  [/^\/$/, loadLanding],
  [/^\/restaurants\/[^/]+\/menu\/?$/, loadMenu],
  [/^\/restaurants\/[^/]+\/?$/, loadChainHub],
  [/^\/(catalog(\/[^/]+)?|restaurants)\/?$/, loadCatalog],
  [/^\/search\/?$/, loadSearch],
  [/^\/tariffs\/?$/, loadTariffs],
]

export function routeLoader(path) {
  const pathname = String(path || '').split(/[?#]/)[0]
  return ROUTES.find(([pattern]) => pattern.test(pathname))?.[1] || null
}

export function preloadRoute(path) {
  // Ошибку загрузки покажет сама страница, здесь её только не роняем.
  routeLoader(path)?.().catch(() => {})
}
