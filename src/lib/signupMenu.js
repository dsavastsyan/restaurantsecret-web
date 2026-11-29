// Ресторан регистрации: адрес (slug) последнего меню ресторана, открытого в этом браузере
// перед регистрацией. Страница меню его запоминает, страница входа передаёт в
// POST /auth/verify-otp полем signup_menu_slug. Сервер сохраняет его один раз, при создании
// аккаунта на сайте, и по нему шлёт письмо «Меню <ресторан> - разовый доступ».
// Хранится в localStorage: переживает переход на страницу входа, ввод кода и новую вкладку.

const STORAGE_KEY = 'rs_signup_menu'
// То же правило, что на сервере (users_signup_menu_slug_check).
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,99}$/
// Меню, открытое больше недели назад, рестораном регистрации уже не считаем.
export const SIGNUP_MENU_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function normalizeSignupMenuSlug(value) {
  if (typeof value !== 'string') return null
  const slug = value.trim().toLowerCase()
  return SLUG_RE.test(slug) ? slug : null
}

/** Запомнить открытое меню ресторана. Неподходящий адрес не трогает уже сохранённый. */
export function rememberSignupMenuSlug(value, { storage = defaultStorage(), now = Date.now() } = {}) {
  const slug = normalizeSignupMenuSlug(value)
  if (!slug || !storage) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ slug, at: now }))
  } catch {
    // хранилище недоступно или переполнено: вход работает и без этого поля
  }
}

/** slug последнего открытого меню или null, если его нет, он устарел или запись повреждена. */
export function readSignupMenuSlug({ storage = defaultStorage(), now = Date.now() } = {}) {
  if (!storage) return null
  try {
    const stored = JSON.parse(storage.getItem(STORAGE_KEY) || 'null')
    const slug = normalizeSignupMenuSlug(stored?.slug)
    const at = Number(stored?.at)
    if (!slug || !Number.isFinite(at)) return null
    if (now - at > SIGNUP_MENU_MAX_AGE_MS || at - now > 60 * 1000) return null
    return slug
  } catch {
    return null
  }
}

/** Тело запроса POST /auth/verify-otp: поле добавляется, только когда ресторан известен. */
export function buildVerifyOtpBody(email, code, options) {
  const signupMenuSlug = readSignupMenuSlug(options)
  return signupMenuSlug ? { email, code, signup_menu_slug: signupMenuSlug } : { email, code }
}
