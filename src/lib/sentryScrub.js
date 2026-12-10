// Что не должно уезжать в Sentry (он в Германии): IP посетителя, отметки о
// каждом визите, параметры адресов и секретные части персональных ссылок.

// Ссылки, где сам путь и есть ключ: письма (промо, отписка) и QR-код меню,
// плюс те же ключи в запросах к API.
const SECRET_PATH = /\/(promo\/link|promo(?!\/link\/)|unsubscribe|menu-qr|qr)\/[^/?#\s"'<>]+/g
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g
// Адрес внутри обычного текста (сообщение консоли, текст ошибки).
const URL_TAIL_IN_TEXT = /((?:https?:\/\/|\/)[^\s"'<>()?#]*)[?#][^\s"'<>)]*/g
// Поля, в которых лежит ровно один адрес: там отрезаем всё после ? и #,
// даже если в значении есть пробелы.
const URL_KEYS = new Set(['url', 'from', 'to', 'Referer', 'filename', 'abs_path'])

function maskSecrets(value) {
    return value.replace(SECRET_PATH, '/$1/:token').replace(JWT, ':token')
}

export function scrubUrl(value) {
    return maskSecrets(value.split(/[?#]/)[0])
}

export function scrubText(value) {
    return maskSecrets(value.replace(URL_TAIL_IN_TEXT, '$1'))
}

function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false
    const proto = Object.getPrototypeOf(value)
    return proto === Object.prototype || proto === null
}

function scrubValue(value, key, seen) {
    if (typeof value === 'string') {
        return URL_KEYS.has(key) ? scrubUrl(value) : scrubText(value)
    }
    if (!Array.isArray(value) && !isPlainObject(value)) return value
    if (seen.has(value)) return seen.get(value)

    const copy = Array.isArray(value) ? [] : {}
    seen.set(value, copy)
    for (const [childKey, child] of Object.entries(value)) {
        // Служебные объекты SDK: на сервер они не отправляются.
        copy[childKey] = childKey === 'sdkProcessingMetadata'
            ? child
            : scrubValue(child, childKey, seen)
    }
    return copy
}

export function scrubEvent(event) {
    return scrubValue(event, '', new Map())
}

export const SENTRY_PRIVACY_OPTIONS = {
    // Запрещает Sentry определять IP посетителя.
    dataCollection: { userInfo: false },
    // BrowserSession шлёт отметку о визите при каждом заходе, даже без ошибки.
    integrations: (defaults) => defaults.filter(({ name }) => name !== 'BrowserSession'),
}
