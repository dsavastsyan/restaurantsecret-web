// Ссылки с сайта в приложение AnyEat (фича «С сайта в приложение», SPEC 2.1–2.3).
import { PD_API_BASE } from '../config/api.js'

/** `ios` / `android` / `desktop`. Те же правила, что на сервере (pd-api lib/client-device.js):
 *  iPad с «десктопным» Safari сервер считает компьютером, поэтому и мы тоже. */
export function visitorDevice(userAgent = globalThis.navigator?.userAgent) {
  const ua = String(userAgent || '')
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

/** Через `/go/<метка>` идёт только кнопка, чей магазин совпадает с телефоном посетителя.
 *  Остальные остаются прямыми: иначе на компьютере обе кнопки уведут на anyeat.ru. */
export function taggedStoreUrl({ directUrl, store, tag, device = visitorDevice(), pdBase = PD_API_BASE }) {
  return device === store ? `${pdBase}/go/${tag}` : directUrl
}

/** Адрес кнопки блока: приложение открывает его само, остальных сервер ведёт в магазин. */
export function siteAppLink(slug, tag = 'menu_block', pdBase = PD_API_BASE) {
  const host = String(pdBase).includes('staging-pd')
    ? 'https://staging-open.restaurantsecret.ru'
    : 'https://open.restaurantsecret.ru'
  return `${host}/r/${encodeURIComponent(slug)}?p=${tag}`
}

/** После какой по счёту карточки (с нуля) в показанном списке стоит блок:
 *  после третьей, а если блюд меньше — после последней. `null` — блюд нет. */
export function appBlockIndex(totalDishes) {
  return totalDishes > 0 ? Math.min(3, totalDishes) - 1 : null
}
