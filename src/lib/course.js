// Чистые функции для страниц курса «Наука о фитнесе»: доступ по тарифу, список уроков,
// соседние уроки и прогресс «пройдено». Структура курса приходит аргументом (см. src/content/course-outline.json),
// поэтому функции проверяются в node без сборки.

export const TIER_IDS = ['osnovy', 'polny', 'maksimum']

const TIER_RANK = { osnovy: 0, polny: 1, maksimum: 2 }

export const PROGRESS_STORAGE_KEY = 'rs_course_progress_v1'

/** Тариф темы входит в тариф пользователя, если он не выше. Старший тариф включает все младшие. */
export function isTierIncluded(topicTier, userTier) {
  if (!(topicTier in TIER_RANK) || !(userTier in TIER_RANK)) return false
  return TIER_RANK[topicTier] <= TIER_RANK[userTier]
}

/** Темы курса, сгруппированные по частям, в порядке программы. */
export function groupTopicsByPart(outline) {
  return outline.parts.map((part) => ({
    ...part,
    topics: outline.topics.filter((topic) => topic.part === part.n),
  }))
}

/** Все готовые уроки подряд, у каждого есть ссылка на тему. */
export function flattenLessons(outline) {
  const lessons = []
  for (const topic of outline.topics) {
    for (const lesson of topic.lessons) {
      lessons.push({ ...lesson, topic })
    }
  }
  return lessons
}

export function findLesson(outline, lessonId) {
  return flattenLessons(outline).find((lesson) => lesson.id === lessonId) || null
}

/** Бесплатный урок: первый с free === true. */
export function findFreeLesson(outline) {
  return flattenLessons(outline).find((lesson) => lesson.free === true) || null
}

/** Сколько тем входит в каждый тариф (старший включает младшие). */
export function countTopicsForTier(outline, tierId) {
  return outline.topics.filter((topic) => isTierIncluded(topic.tier, tierId)).length
}

/** Предыдущий и следующий урок в общем порядке. */
export function getLessonNeighbors(outline, lessonId) {
  const lessons = flattenLessons(outline)
  const index = lessons.findIndex((lesson) => lesson.id === lessonId)
  if (index === -1) return { prev: null, next: null }
  return {
    prev: index > 0 ? lessons[index - 1] : null,
    next: index < lessons.length - 1 ? lessons[index + 1] : null,
  }
}

/** Заглавная первая буква: цели уроков в данных написаны со строчной. */
export function capitalizeFirst(text) {
  if (!text) return ''
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Прогресс хранится как массив id пройденных уроков. Любая ошибка хранилища даёт пустой прогресс. */
export function readProgress(storage) {
  try {
    const raw = storage?.getItem(PROGRESS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function writeProgress(storage, ids) {
  try {
    storage?.setItem(PROGRESS_STORAGE_KEY, JSON.stringify([...new Set(ids)]))
    return true
  } catch {
    return false
  }
}

export function toggleLessonDone(ids, lessonId) {
  return ids.includes(lessonId) ? ids.filter((id) => id !== lessonId) : [...ids, lessonId]
}

// ---- Подсчёты по данным: число уроков и хронометраж считаются из структуры курса, не пишутся руками ----

/** «≈ 2–3 минуты · 1 видео» -> { min: 2, max: 3 }. Строка без минут даёт null. */
export function parseDurationRange(text) {
  const match = /(\d+)(?:\s*[–-]\s*(\d+))?\s*мин/.exec(String(text || ''))
  if (!match) return null
  const min = Number(match[1])
  const max = match[2] ? Number(match[2]) : min
  return { min, max }
}

/** Суммарная длительность уроков: границы и середина (для подписи «≈ N минут»). */
export function sumDurations(lessons) {
  let min = 0
  let max = 0
  for (const lesson of lessons) {
    const range = parseDurationRange(lesson.duration)
    if (!range) continue
    min += range.min
    max += range.max
  }
  return { min, max, mid: Math.round((min + max) / 2) }
}

/** Крайние значения длительности одного урока по всему курсу: «от 2 до 5 минут». */
export function lessonDurationBounds(outline) {
  const ranges = flattenLessons(outline).map((lesson) => parseDurationRange(lesson.duration)).filter(Boolean)
  if (ranges.length === 0) return null
  return {
    min: Math.min(...ranges.map((range) => range.min)),
    max: Math.max(...ranges.map((range) => range.max)),
  }
}

export function getCourseStats(outline) {
  const lessons = flattenLessons(outline)
  return {
    topics: outline.topics.length,
    topicsWithLessons: outline.topics.filter((topic) => topic.lessons.length > 0).length,
    lessons: lessons.length,
    durations: sumDurations(lessons),
    lessonBounds: lessonDurationBounds(outline),
  }
}

export function getTopicStats(topic) {
  return { lessons: topic.lessons.length, durations: sumDurations(topic.lessons) }
}

export function pluralizeRu(count, one, few, many) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function formatRub(value) {
  return `${new Intl.NumberFormat('ru-RU').format(value).replace(/ | /g, ' ')} ₽`
}

/** «≈ 8 минут», для больших значений «≈ 2,5 часа». */
export function formatApproxMinutes(minutes) {
  if (minutes >= 90) {
    const hours = Math.round((minutes / 60) * 2) / 2
    const text = String(hours).replace('.', ',')
    return `≈ ${text} ${pluralizeRu(hours, 'час', 'часа', 'часов')}`
  }
  return `≈ ${minutes} ${pluralizeRu(minutes, 'минута', 'минуты', 'минут')}`
}
