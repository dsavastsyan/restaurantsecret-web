import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { buildOutline } from '../scripts/build-course-outline.mjs'
import {
  countTopicsForTier,
  findFreeLesson,
  flattenLessons,
  getLessonNeighbors,
  groupTopicsByPart,
  isTierIncluded,
  readProgress,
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

test('строка продавца на странице курса совпадает с футером', () => {
  const footer = readFileSync(new URL('../src/components/Footer.jsx', import.meta.url), 'utf8')
  const page = readFileSync(new URL('../src/pages/course/CoursePage.jsx', import.meta.url), 'utf8')
  const line = /SELLER_LINE = '([^']+)'/.exec(page)?.[1]
  assert.ok(line)
  assert.ok(footer.includes(line))
})

test('тексты страниц курса без длинного тире', () => {
  for (const file of ['CoursePage.jsx', 'CourseFree.jsx', 'CourseLearn.jsx', 'CourseLesson.jsx', 'CoursePlaceholders.jsx', 'config.js']) {
    const source = readFileSync(new URL(`../src/pages/course/${file}`, import.meta.url), 'utf8')
    assert.ok(!source.includes(EM_DASH), `${file}: длинное тире`)
  }
})

test('страницы курса закрыты от индексации и не попадают в sitemap', () => {
  for (const file of ['CoursePage.jsx', 'CourseFree.jsx', 'CourseLearn.jsx', 'CourseLesson.jsx']) {
    const source = readFileSync(new URL(`../src/pages/course/${file}`, import.meta.url), 'utf8')
    assert.match(source, /robots: 'noindex, nofollow'/, file)
  }
  const sitemap = readFileSync(new URL('../scripts/generate-sitemap.js', import.meta.url), 'utf8')
  assert.ok(!sitemap.includes('/course'))
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
  assert.match(headers, /\/course\/\*\n\s+X-Robots-Tag: noindex/)
})
