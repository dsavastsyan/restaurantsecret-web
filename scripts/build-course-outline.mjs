// Выгружает облегчённую структуру курса «Наука о фитнесе» из course.json в src/content/course-outline.json.
// В выгрузку попадают только структура и названия: тексты уроков (script, notes, research, plan, lead, editorial,
// hint) на сайт не переносятся.
//
// Запуск: node scripts/build-course-outline.mjs <путь к course.json> [путь для результата]
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TIER_IDS = ['osnovy', 'polny', 'maksimum']

export function buildOutline(course) {
  const parts = (course.parts || []).map((part) => ({ n: part.n, title: part.title }))
  const tiers = (course.tiers || []).map((tier) => ({
    id: tier.id,
    title: tier.title,
    topics: tier.topics,
    price: tier.price,
  }))
  const topics = (course.topics || []).map((topic) => {
    if (!TIER_IDS.includes(topic.tier)) {
      throw new Error(`Тема ${topic.n}: неизвестный тариф «${topic.tier}»`)
    }
    return {
      n: topic.n,
      part: topic.part,
      tier: topic.tier,
      title: topic.title,
      workTitle: topic.workTitle || null,
      lessons: (topic.lessons || []).map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        duration: lesson.duration || null,
        objective: lesson.objective || null,
        free: lesson.free === true,
      })),
    }
  })
  return {
    name: course.name,
    brand: course.brand,
    parts,
    tiers,
    topics,
  }
}

async function main() {
  const [source, target] = process.argv.slice(2)
  if (!source) {
    console.error('Использование: node scripts/build-course-outline.mjs <путь к course.json> [путь для результата]')
    process.exit(1)
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const out = resolve(target || resolve(root, 'src/content/course-outline.json'))
  const course = JSON.parse(await readFile(resolve(source), 'utf8'))
  const outline = buildOutline(course)
  await mkdir(dirname(out), { recursive: true })
  await writeFile(out, `${JSON.stringify(outline, null, 2)}\n`)
  const lessonCount = outline.topics.reduce((sum, topic) => sum + topic.lessons.length, 0)
  console.log(`Тем: ${outline.topics.length}, уроков: ${lessonCount} -> ${out}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main()
}
