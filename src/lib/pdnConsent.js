// Согласие на обработку персональных данных в формах, где посетитель без входа
// оставляет почту или телефон. Вошедший дал согласие при регистрации.

export const PDN_CONSENT_VERSION = 'pdn-consent-2026-11-29'
// Версия в ключе: после новой редакции согласия спросим заново.
export const PDN_CONSENT_STORAGE_KEY = `rs_pdn_consent:${PDN_CONSENT_VERSION}`

export function hasStoredPdnConsent(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(PDN_CONSENT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function rememberPdnConsent(storage = globalThis.localStorage) {
  try {
    storage?.setItem(PDN_CONSENT_STORAGE_KEY, '1')
  } catch {
    // Хранилище недоступно: в следующий раз просто спросим ещё раз.
  }
}

// ask — показать галочку; blocked — без неё отправлять нельзя;
// fields — что добавить в тело запроса.
export function pdnConsentState({ contact, isLoggedIn, stored, checked }) {
  const isNeeded = !isLoggedIn && String(contact || '').trim() !== ''
  const ask = isNeeded && !stored
  const blocked = ask && !checked
  return {
    ask,
    blocked,
    fields: isNeeded && !blocked
      ? { pdn_consent: true, pdn_consent_version: PDN_CONSENT_VERSION }
      : {},
  }
}
