// Отправка меню с КБЖУ с сайта: проверки файлов и ссылки, порядок загрузки.
// Всё проверяется обычным `node --test`; запросы передаются снаружи.
import { prepareUpload } from './kbjuImage.js'

export const MAX_FILES = 10
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_LINK_LENGTH = 500

const TYPES_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
}
const ACCEPTED_TYPES = new Set(Object.values(TYPES_BY_EXTENSION))
export const FILE_ACCEPT = [...ACCEPTED_TYPES].join(',')

// Часть браузеров не заполняет тип файла, тогда смотрим на расширение.
export function fileContentType(file) {
  if (ACCEPTED_TYPES.has(file?.type)) return file.type
  if (file?.type) return null
  const extension = String(file?.name || '').split('.').pop().toLowerCase()
  return TYPES_BY_EXTENSION[extension] || null
}

export function addFiles(current, incoming) {
  const files = [...current]
  let rejected = false
  let overflow = false
  for (const file of incoming) {
    if (!fileContentType(file) || !(file.size > 0) || file.size > MAX_FILE_BYTES) {
      rejected = true
    } else if (files.length >= MAX_FILES) {
      overflow = true
    } else {
      files.push(file)
    }
  }
  return { files, rejected, overflow }
}

// '' — ссылки нет, null — это не ссылка. Сервер принимает только https.
export function normalizeMenuLink(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  if (/\s/.test(text)) return null
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)?.[1]?.toLowerCase()
  if (scheme && scheme !== 'http' && scheme !== 'https') return null
  const withScheme = scheme ? text.replace(/^http:/i, 'https:') : `https://${text}`
  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.') || url.href.length > MAX_LINK_LENGTH) return null
    return url.href
  } catch {
    return null
  }
}

// Ключ строки из copy.ru.json для ошибки запроса.
export function errorCopyKey(error) {
  const code = error?.payload?.error
  if (error?.status === 429 || code === 'rate_limited') return 'error_limit'
  if (error?.status === 413 || code === 'invalid_attachment') return 'error_file'
  if (code === 'need_file_or_link') return 'need_something'
  return 'error_send'
}

const withoutEmpty = (fields) => Object.fromEntries(
  Object.entries(fields)
    .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
    .filter(([, value]) => value !== undefined && value !== null && value !== ''),
)

// Сначала файлы (presign и PUT), затем сама заявка. `uploaded` помнит уже
// загруженные файлы, чтобы повтор после ошибки не тратил суточный лимит.
export async function sendMenuSubmission(
  { fields, files = [], uploaded = new Map() },
  { presign, upload, submit, prepare = prepareUpload },
) {
  // Все фото пересохраняются до первого запроса: нечитаемый файл не тратит лимит.
  const prepared = new Map()
  for (const file of files) {
    if (uploaded.has(file)) continue
    const ready = await prepare(file, fileContentType(file))
    if (ready.body.size > MAX_FILE_BYTES) {
      throw Object.assign(new Error('invalid_attachment'), { payload: { error: 'invalid_attachment' } })
    }
    prepared.set(file, ready)
  }

  const uploadIds = []
  for (const file of files) {
    let uploadId = uploaded.get(file)
    if (!uploadId) {
      const { body, contentType } = prepared.get(file)
      const ticket = await presign({ content_type: contentType, byte_size: body.size })
      await upload(ticket, body, contentType)
      uploadId = ticket.upload_id
      uploaded.set(file, uploadId)
    }
    uploadIds.push(uploadId)
  }

  try {
    await submit({
      ...withoutEmpty(fields),
      upload_ids: uploadIds,
      // Согласие на файлы человек даёт нажатием «Отправить» под текстом files_notice.
      consent: uploadIds.length > 0,
    })
  } catch (error) {
    if (error?.payload?.error === 'invalid_attachment') uploaded.clear()
    throw error
  }
}
