// Кнопки «Заказать» и «Забронировать» на странице заведения (поле partnerLinks в ответе меню).
const KIND_LABELS = { order: 'Заказать', booking: 'Забронировать' }

// Только ссылки, которые можно показать как рекламу: https, рекламодатель и erid.
export function partnerButtons(links) {
  if (!Array.isArray(links)) return []
  return links.flatMap((link) => {
    const label = KIND_LABELS[link?.kind]
    if (!label || !link.service || !String(link.url || '').startsWith('https://')) return []
    if (!link.advertiser || !link.erid) return []
    return [{ ...link, label }]
  })
}

export function partnerEventProps(slug, button) {
  return { slug, service: button.service, kind: button.kind }
}
