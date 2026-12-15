import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { buildOutline } from '../scripts/build-course-outline.mjs'
import { COURSE_PATHS, resolveCourseEnabled } from '../src/config/course.js'
import {
  countTopicsForTier,
  findFreeLesson,
  flattenLessons,
  formatApproxMinutes,
  getCourseStats,
  getLessonNeighbors,
  getTopicStats,
  groupTopicsByPart,
  isTierIncluded,
  parseDurationRange,
  readProgress,
  sumDurations,
  toggleLessonDone,
  writeProgress,
} from '../src/lib/course.js'

const outline = JSON.parse(readFileSync(new URL('../src/content/course-outline.json', import.meta.url), 'utf8'))

const EM_DASH = '—'

test('выгрузка структуры не содержит текстов уроков', () => {
  const course = {
    name: 'Курс',
    brand: 'Бренд',
    parts: [{ n: 1, title: 'Часть' }],
    tiers: [{ id: 'osnovy', title: 'Основы', topics: 1, price: 990, target: '1 990', blocks: 'x' }],
    topics: [{
      n: 1,
      part: 1,
      tier: 'osnovy',
      title: 'Тема',
      hint: 'секрет-подсказка',
      lead: 'секрет-лид',
      plan: ['секрет-план'],
      research: [{ q: 'секрет-ресерч' }],
      editorial: 'секрет-редактура',
      lessons: [{ id: '1.1', title: 'Урок', duration: '3 минуты', objective: 'цель', script: 'секрет-сценарий', notes: 'секрет-конспект', free: true }],
    }],
  }
  const json = JSON.stringify(buildOutline(course))
  assert.ok(!json.includes('секрет'))
  assert.deepEqual(Object.keys(buildOutline(course).topics[0].lessons[0]).sort(), ['duration', 'free', 'id', 'objective', 'title'])
})

test('выгрузка отклоняет неизвестный тариф темы', () => {
  assert.throws(() => buildOutline({ parts: [], tiers: [], topics: [{ n: 1, part: 1, tier: 'vip', title: 'Т', lessons: [] }] }))
})

test('структура курса: 36 тем, 4 части, тарифы 14, 28 и 36 тем', () => {
  assert.equal(outline.topics.length, 36)
  assert.equal(outline.parts.length, 4)
  assert.equal(countTopicsForTier(outline, 'osnovy'), 14)
  assert.equal(countTopicsForTier(outline, 'polny'), 28)
  assert.equal(countTopicsForTier(outline, 'maksimum'), 36)
  assert.deepEqual(outline.tiers.map((tier) => [tier.id, tier.price]), [['osnovy', 990], ['polny', 2490], ['maksimum', 4900]])
})

test('в выгрузке нет полей с текстами уроков и длинного тире', () => {
  const raw = readFileSync(new URL('../src/content/course-outline.json', import.meta.url), 'utf8')
  for (const key of ['"script"', '"notes"', '"research"', '"plan"', '"editorial"']) {
    assert.ok(!raw.includes(key), `лишнее поле ${key}`)
  }
  assert.ok(!raw.includes(EM_DASH))
})

test('бесплатный урок один: 19.2', () => {
  assert.equal(findFreeLesson(outline).id, '19.2')
  assert.equal(flattenLessons(outline).filter((lesson) => lesson.free).length, 1)
})

test('доступ по тарифу: старший тариф включает младшие', () => {
  assert.equal(isTierIncluded('osnovy', 'osnovy'), true)
  assert.equal(isTierIncluded('polny', 'osnovy'), false)
  assert.equal(isTierIncluded('osnovy', 'maksimum'), true)
  assert.equal(isTierIncluded('maksimum', 'polny'), false)
  assert.equal(isTierIncluded('unknown', 'osnovy'), false)
})

test('части содержат все темы по порядку', () => {
  const parts = groupTopicsByPart(outline)
  assert.equal(parts.reduce((sum, part) => sum + part.topics.length, 0), 36)
  assert.deepEqual(parts[0].topics.map((topic) => topic.n).slice(0, 3), [1, 2, 3])
})

test('соседние уроки', () => {
  const lessons = flattenLessons(outline)
  const first = lessons[0]
  const last = lessons[lessons.length - 1]
  assert.equal(getLessonNeighbors(outline, first.id).prev, null)
  assert.equal(getLessonNeighbors(outline, last.id).next, null)
  assert.equal(getLessonNeighbors(outline, '19.2').prev.id, '19.1')
  assert.equal(getLessonNeighbors(outline, '19.2').next.id, '19.3')
  assert.deepEqual(getLessonNeighbors(outline, 'нет'), { prev: null, next: null })
})

test('прогресс: чтение, запись и устойчивость к ошибкам хранилища', () => {
  const store = new Map()
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
  assert.deepEqual(readProgress(storage), [])
  assert.equal(writeProgress(storage, ['2.1', '2.1', '2.2']), true)
  assert.deepEqual(readProgress(storage), ['2.1', '2.2'])
  assert.deepEqual(toggleLessonDone(['2.1'], '2.1'), [])
  assert.deepEqual(toggleLessonDone(['2.1'], '2.2'), ['2.1', '2.2'])

  store.set('rs_course_progress_v1', '{сломано')
  assert.deepEqual(readProgress(storage), [])
  assert.deepEqual(readProgress({ getItem() { throw new Error('нет доступа') } }), [])
  assert.equal(writeProgress({ setItem() { throw new Error('квота') } }, ['1.1']), false)
})

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const PAGE_FILES = ['CoursePage.jsx', 'CourseFree.jsx', 'CourseLearn.jsx', 'CourseLesson.jsx', 'CourseParts.jsx', 'config.js']

test('строка продавца на странице курса совпадает с футером', () => {
  const footer = read('../src/components/Footer.jsx')
  const config = read('../src/pages/course/config.js')
  const line = /SELLER_LINE = '([^']+)'/.exec(config)?.[1]
  assert.ok(line)
  assert.ok(footer.includes(line))
})

test('тексты страниц курса без длинного тире', () => {
  for (const file of PAGE_FILES) {
    assert.ok(!read(`../src/pages/course/${file}`).includes(EM_DASH), `${file}: длинное тире`)
  }
  assert.ok(!read('../src/components/CourseNavLink.jsx').includes(EM_DASH))
})

test('страницы курса закрыты от индексации и не попадают в sitemap', () => {
  for (const file of ['CoursePage.jsx', 'CourseFree.jsx', 'CourseLearn.jsx', 'CourseLesson.jsx']) {
    assert.match(read(`../src/pages/course/${file}`), /robots: 'noindex, nofollow'/, file)
  }
  assert.ok(!read('../scripts/generate-sitemap.js').includes('telo-po-faktam'))
  assert.ok(!read('../scripts/generate-sitemap.js').includes('/course'))
  assert.match(read('../public/_headers'), /\/telo-po-faktam\/\*\n\s+X-Robots-Tag: noindex/)
})

test('флаг курса: включён в dev и превью, выключен на проде, принудительно управляется переменной', () => {
  assert.equal(resolveCourseEnabled({}), false)
  assert.equal(resolveCourseEnabled({ VITE_DEPLOY_ENV: 'production' }), false)
  assert.equal(resolveCourseEnabled({ VITE_DEPLOY_ENV: 'preview' }), true)
  assert.equal(resolveCourseEnabled({ DEV: true }), true)
  assert.equal(resolveCourseEnabled({ VITE_COURSE_ENABLED: 'true' }), true)
  assert.equal(resolveCourseEnabled({ VITE_COURSE_ENABLED: 'false', VITE_DEPLOY_ENV: 'preview' }), false)
})

test('пути курса: основной /telo-po-faktam', () => {
  assert.equal(COURSE_PATHS.base, '/telo-po-faktam')
  assert.equal(COURSE_PATHS.free, '/telo-po-faktam/free')
  assert.equal(COURSE_PATHS.learn, '/telo-po-faktam/learn')
  assert.equal(COURSE_PATHS.lesson('19.2'), '/telo-po-faktam/learn/19.2')
  assert.equal(COURSE_PATHS.tariffs, '/telo-po-faktam#tariffs')
})

test('роутер: маршруты и старые /course* стоят за флагом', () => {
  const router = read('../src/routes/Router.jsx')
  const block = /\{COURSE_ENABLED && \(([\s\S]*?)\n          \)\}/.exec(router)?.[1] || ''
  for (const path of ['telo-po-faktam"', 'telo-po-faktam/free"', 'telo-po-faktam/learn"', 'telo-po-faktam/learn/:lessonId"', 'course/*"']) {
    assert.ok(block.includes(`path="${path}`), `нет маршрута ${path}`)
  }
})

test('вкладка в шапке всех четырёх шапок сайта и за флагом', () => {
  for (const file of ['../src/components/NavBar.tsx', '../src/pages/Landing.jsx', '../src/pages/Tariffs.jsx', '../src/pages/HowItWorks.jsx']) {
    assert.match(read(file), /<CourseNavLink/, file)
  }
  assert.match(read('../src/components/CourseNavLink.jsx'), /if \(!COURSE_ENABLED\) return null/)
})

test('длительность: разбор строки и суммы считаются из данных', () => {
  assert.deepEqual(parseDurationRange('≈ 2–3 минуты · 1 видео'), { min: 2, max: 3 })
  assert.deepEqual(parseDurationRange('≈ 3 минуты · 1 видео'), { min: 3, max: 3 })
  assert.equal(parseDurationRange('без времени'), null)
  assert.deepEqual(sumDurations([{ duration: '≈ 2–3 минуты' }, { duration: '≈ 4–5 минут' }]), { min: 6, max: 8, mid: 7 })
  const stats = getCourseStats(outline)
  assert.equal(stats.topics, 36)
  assert.equal(stats.lessons, 49)
  assert.ok(stats.durations.mid > 100 && stats.durations.mid < 200)
  assert.deepEqual(stats.lessonBounds, { min: 2, max: 5 })
  assert.equal(getTopicStats(outline.topics.find((topic) => topic.n === 19)).lessons, 6)
  assert.equal(formatApproxMinutes(8), '≈ 8 минут')
  assert.equal(formatApproxMinutes(150), '≈ 2,5 часа')
})
