// Что считать «страница ещё грузится», пока её прикрывает заставка #rs-splash.

// Карты показывают свою загрузку поверх себя и не должны держать заставку:
// основное содержимое (карточки, меню, поиск) готово раньше, чем точки и тайлы.
export const MAP_SELECTOR = '.catalog-map-column, .restaurant-map-container, .leaflet-container'

const LOADING_SELECTORS = [
  '[aria-busy="true"]',
  '[data-rs-loading="true"]',
  '.catalog-state:not(.catalog-state--empty)',
  '.favorites-loading',
  '.goals-loading',
  '.dish-card__loading',
  '.account-skeleton',
  '.account-history__item--skeleton',
  '.restaurant-card.skeleton',
]

// Сообщение о загрузке всегда с многоточием. Без него это обычная подпись
// («Ищем рестораны в», «Ищем от центральной точки выбранного города.»).
const LOADING_TEXT = /(?:Загружаем|Загрузка|Ищем)[^.…]*(?:…|\.\.\.)/i

export function isLoadingText(text) {
  return LOADING_TEXT.test(text || '')
}

function isInsideMap(node) {
  const element = node?.closest ? node : node?.parentElement
  return Boolean(element?.closest(MAP_SELECTOR))
}

// Меняют ли эти изменения DOM саму страницу. Карта дорисовывает тайлы и метки
// ещё долго; изменения уже снятых со страницы узлов (старые метки) тоже не считаем:
// их удаление и так видно записью на родителе.
export function changesPage(records) {
  return records.some((record) => record.target.isConnected && !isInsideMap(record.target))
}

// Только собственный текст элемента: иначе подпись внутри страницы делает
// «грузящимися» все её обёртки.
function ownText(element) {
  let text = ''
  for (const node of element.childNodes) {
    if (node.nodeType === 3) text += node.textContent
  }
  return text
}

function isVisible(element) {
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && element.getClientRects().length > 0
}

export function hasVisibleLoadingState(root) {
  const holdsSplash = (element) => !isInsideMap(element) && isVisible(element)

  if (Array.from(root.querySelectorAll(LOADING_SELECTORS.join(', '))).some(holdsSplash)) return true

  return Array.from(root.querySelectorAll('*'))
    .some((element) => isLoadingText(ownText(element)) && holdsSplash(element))
}
