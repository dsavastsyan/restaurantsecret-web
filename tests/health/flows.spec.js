// @ts-check
// Часть Б: то, что человек делает на сайте. Ничего не отправляем: ни писем, ни заявок, ни оплат.
import { expect, test } from '@playwright/test'
import { dishesLocked, dishesOpen, dismissHints, open, quiet, seePage, skipIfCaptcha, watch } from './helpers.js'

const MENU = '/restaurants/mouflon/menu/'
let log
test.beforeEach(async ({ page }) => { await quiet(page); log = watch(page) })
test.afterEach(async () => { expect.soft(log.jsErrors, 'ошибки JavaScript по ходу сценария').toEqual([]) })

const homeSearch = (page) => page.getByPlaceholder('Найти ресторан или блюдо')

test.describe('Главная', () => {
  test('числа ресторанов и блюд больше нуля', async ({ page }) => {
    await open(page, '/')
    for (const i of [0, 1]) {
      await expect.poll(async () => Number((await page.locator('.landing-warm__stat > p').nth(i).innerText()).replace(/\D/g, ''))).toBeGreaterThan(100)
    }
  })

  test('поиск подсказывает ресторан по первым буквам', async ({ page }) => {
    await open(page, '/')
    await dismissHints(page)
    await homeSearch(page).fill('mouf')
    await expect(page.locator('.search-input__dropdown')).toContainText('Mouflon')
  })

  test('Enter ведёт в каталог с результатами', async ({ page }) => {
    await open(page, '/')
    await dismissHints(page)
    await homeSearch(page).fill('суши')
    await homeSearch(page).press('Enter')
    await expect(page).toHaveURL(/\/catalog/)
    await seePage(page)
    skipIfCaptcha(log)
    await expect(page.locator('.catalog-card').first()).toBeAttached()
  })

  test('популярный запрос ведёт к результатам', async ({ page }) => {
    await open(page, '/')
    await dismissHints(page)
    await page.locator('.landing-warm__chip').first().click()
    await expect(page).toHaveURL(/\/(catalog|search)/)
    await seePage(page)
    skipIfCaptcha(log)
    await expect(page.locator('.catalog-card, .search-results li').first()).toBeAttached()
  })

  for (const link of ['Все рестораны', 'Предложить КБЖУ']) {
    test(`ссылка «${link}» в шапке открывает страницу`, async ({ page }) => {
      await open(page, '/')
      await dismissHints(page)
      await page.getByRole('link', { name: link }).first().click()
      await expect(page).not.toHaveURL(/pages\.dev\/?$/)
      await seePage(page)
      await expect(page.locator('h1').first()).toBeVisible()
    })
  }

  test('«Поддержка» в шапке ведёт в Telegram-поддержку', async ({ page }) => {
    await open(page, '/')
    await expect(page.getByRole('link', { name: 'Поддержка' }).first()).toHaveAttribute('href', /t\.me\/RestSecretSupport_bot/)
  })

  for (const link of ['Пользовательское соглашение', 'Политика конфиденциальности', 'Тарифы', 'Как работает']) {
    test(`ссылка «${link}» в подвале открывает страницу`, async ({ page }) => {
      await open(page, '/')
      await dismissHints(page)
      await page.locator('footer').getByRole('link', { name: link }).first().click()
      await expect(page).not.toHaveURL(/pages\.dev\/?$/)
      await expect.poll(async () => (await page.locator('body').innerText()).length).toBeGreaterThan(400)
    })
  }
})

test.describe('Каталог', () => {
  test.beforeEach(async ({ page }) => {
    await open(page, '/catalog/')
    skipIfCaptcha(log)
    await dismissHints(page)
  })

  // На телефоне каталог открывается картой; переключатель жмём, только если список ещё свёрнут.
  const showList = async (page) => {
    const toggle = page.locator('.catalog-mobile-view-toggle')
    if (!(await toggle.isVisible().catch(() => false))) return
    if ((await toggle.innerText()).trim() === 'Список') await toggle.click()
  }

  test('есть карточки ресторанов и их число в шапке', async ({ page }) => {
    await showList(page)
    await expect.poll(() => page.locator('.catalog-card').count()).toBeGreaterThan(3)
    await expect(page.locator('.catalog-results')).toContainText(/Найдено:\s*[\d\s]{2,}/)
  })

  test('карта рисуется и на ней есть точки', async ({ page }) => {
    await expect(page.locator('.catalog-map-panel .maplibregl-canvas')).toBeVisible()
    await expect(page.locator('.catalog-map-panel .leaflet-marker-pane > *').first()).toBeVisible()
  })

  test('карту можно приблизить', async ({ page }) => {
    await page.locator('.catalog-map-panel .leaflet-control-zoom-in').click()
    await expect(page.locator('.catalog-map-panel .leaflet-marker-pane > *').first()).toBeVisible()
  })

  test('поиск по названию находит ресторан', async ({ page }) => {
    await page.locator('.catalog-search__input').fill('mouflon')
    await page.locator('.catalog-search__input').press('Enter')
    await showList(page)
    await expect(page.locator('.catalog-card').first()).toContainText(/mouflon/i)
  })

  test('бессмысленный запрос показывает пустой результат, а не вечную загрузку', async ({ page }) => {
    await page.locator('.catalog-search__input').fill('зщшгнекуцй')
    await page.locator('.catalog-search__input').press('Enter')
    await showList(page)
    await expect(page.locator('.catalog-state--empty').first()).toBeVisible()
    await expect(page.locator('.catalog-card')).toHaveCount(0)
  })

  test('из карточки открывается меню, «назад» возвращает в каталог', async ({ page }) => {
    await showList(page)
    await page.locator('.catalog-card:not(.catalog-card--chain)').first().getByRole('button', { name: 'Открыть меню' }).click()
    await expect(page).toHaveURL(/\/restaurants\/[^/]+/)
    await seePage(page)
    await expect(page.locator('h1').first()).not.toBeEmpty()
    await page.goBack()
    await expect(page).toHaveURL(/\/catalog/)
    await seePage(page)
    await showList(page)
    await expect(page.locator('.catalog-card').first()).toBeVisible()
  })

  test('вторая страница списка показывает другие рестораны', async ({ page }) => {
    await showList(page)
    const first = page.locator('.catalog-card').first()
    await expect(first).toBeVisible()
    const before = await first.getAttribute('aria-label')
    await page.getByRole('button', { name: 'Следующая страница' }).click()
    await expect(page.locator('.catalog-card').first()).not.toHaveAttribute('aria-label', before || '')
  })
})

test.describe('Меню ресторана', () => {
  test.beforeEach(async ({ page }) => {
    await open(page, MENU)
    skipIfCaptcha(log)
    await dismissHints(page)
  })

  test('первые три блюда открыты с калориями, дальше закрыто подпиской', async ({ page }) => {
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
    await expect(dishesOpen(page)).toHaveCount(3)
  })

  test('обещание «блюд без регистрации» на тарифах совпадает с меню', async ({ page }) => {
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
    const open = await dishesOpen(page).count()
    await page.goto('/tariffs/')
    await seePage(page)
    const promised = Number((await page.locator('#root').innerText()).match(/Просмотр (\d+) блюд/)?.[1])
    expect(promised, `на тарифах обещано ${promised}, в меню открыто ${open}`).toBe(open)
  })

  test('поиск по блюду находит блюда и предлагает их посмотреть', async ({ page }) => {
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
    await page.getByPlaceholder('Поиск по блюду').fill('омлет')
    await expect(page.locator('.rsm2-filtered-access')).toContainText('Подходящие блюда найдены')
    await expect(page.locator('.rsm2-filtered-access__count')).toContainText(/\d/)
  })

  test('бессмысленный поиск по блюду говорит, что ничего нет', async ({ page }) => {
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
    await page.getByPlaceholder('Поиск по блюду').fill('зщшгнекуцй')
    await expect(page.locator('.rsm2-filtered-access')).toContainText('не найдены')
  })

  test('категория в ленте переключается', async ({ page }) => {
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
    const chip = page.locator('.rsm2-cat', { hasText: 'От пекаря' }).filter({ visible: true }).first()
    await chip.click()
    await expect(chip).toHaveClass(/is-on/)
    // Категория без подписки считается фильтром: число позиций и приглашение.
    await expect(page.locator('.rsm2-filtered-access')).toContainText('Подходящие блюда найдены')
  })

  test('быстрый фильтр «Мало калорий» применяется и сбрасывается', async ({ page }) => {
    const toggle = page.locator('.rsm2-filter-toggle')
    const chip = page.locator('.rsm2-chip', { hasText: 'Мало калорий' }).first()
    if (!(await chip.isVisible())) await toggle.click()
    await chip.click()
    // Без подписки подходящие блюда показываются числом и приглашением, а не списком.
    await expect(page.locator('.rsm2-filtered-access')).toContainText('Подходящие блюда')
    await chip.click()
    await expect.poll(() => dishesLocked(page).count()).toBeGreaterThan(0)
  })

  test('кнопка у закрытого блюда открывает окно входа', async ({ page }) => {
    await dishesLocked(page).first().click()
    // Гость сначала оставляет почту, цены показываются после кода из письма.
    await expect(page.getByRole('textbox', { name: 'Ваша почта' })).toBeVisible()
  })

  test('перезагрузка страницы меню не даёт пустой экран', async ({ page }) => {
    await page.reload()
    await seePage(page)
    await expect(page.locator('h1').first()).toContainText('Mouflon')
  })
})

test.describe('Сеть ресторанов', () => {
  test('из списка филиалов открывается меню', async ({ page }) => {
    await open(page, '/restaurants/frank-by-basta/')
    skipIfCaptcha(log)
    await dismissHints(page)
    expect(await page.locator('.chain-hub__card').count()).toBeGreaterThan(5)
    await page.locator('.chain-hub__card').first().click()
    await expect(page).toHaveURL(/\/menu/)
    await seePage(page)
    await expect(page.locator('h1').first()).toBeVisible()
  })

  test('выбор другого города меняет филиалы', async ({ page }) => {
    await open(page, '/restaurants/frank-by-basta/')
    skipIfCaptcha(log)
    await dismissHints(page)
    const first = await page.locator('.chain-hub__card').first().innerText()
    await page.locator('#root select').first().selectOption({ index: 1 })
    await expect(page.locator('.chain-hub__card').first()).not.toHaveText(first, { useInnerText: true })
  })
})

test.describe('Поиск', () => {
  test('по слову находит рестораны', async ({ page }) => {
    await open(page, '/search?q=%D1%81%D1%83%D1%88%D0%B8')
    skipIfCaptcha(log)
    await expect(page.locator('.search-results li').first()).toBeVisible()
  })

  test('по бессмыслице говорит, что ничего нет', async ({ page }) => {
    await open(page, '/search?q=%D0%B7%D1%89%D1%88%D0%B3%D0%BD%D0%B5')
    skipIfCaptcha(log)
    await expect(page.locator('.search-state--empty')).toBeVisible()
  })

  test('без запроса страница не грузится вечно', async ({ page }) => {
    await open(page, '/search')
    await expect(page.locator('.search-page__input')).toBeVisible()
    await expect(page.getByText('Ищем…')).toHaveCount(0)
  })
})

test.describe('Вход и формы', () => {
  test('без согласий код не запросить', async ({ page }) => {
    await open(page, '/login')
    await page.getByPlaceholder('name@mail.ru').fill('health-check@example.com')
    const sent = []
    page.on('request', (r) => r.url().includes('request-otp') && sent.push(r.url()))
    const button = page.getByRole('button', { name: 'Получить код' })
    if (await button.isEnabled()) await button.click()
    await page.waitForTimeout(1000)
    expect(sent, 'запрос кода ушёл без согласий').toEqual([])
  })

  test('пустой отзыв не отправляется', async ({ page }) => {
    await open(page, '/feedback')
    const sent = []
    page.on('request', (r) => r.method() === 'POST' && /feedback/.test(r.url()) && sent.push(r.url()))
    await page.getByRole('button', { name: 'Отправить отзыв' }).click({ force: true })
    await page.waitForTimeout(1000)
    expect(sent).toEqual([])
  })

  for (const choice of ['Запросить КБЖУ', 'Добавить КБЖУ', 'Я представляю ресторан']) {
    test(`«Предложить КБЖУ»: кнопка «${choice}» что-то открывает`, async ({ page }) => {
      await open(page, '/suggest-kbju/')
      await dismissHints(page)
      const before = await page.locator('body').innerHTML()
      await page.getByRole('button', { name: new RegExp(choice) }).first().click()
      await expect.poll(() => page.locator('body').innerHTML()).not.toBe(before)
    })
  }

  test('вопросы на «Как это работает» раскрываются', async ({ page }) => {
    await open(page, '/how-it-works/')
    await dismissHints(page)
    const q = page.getByRole('button', { name: /Насколько точные данные/ })
    const before = (await page.locator('#root').innerText()).length
    await q.click()
    await expect.poll(async () => (await page.locator('#root').innerText()).length).toBeGreaterThan(before)
  })

  test('тарифы: цены 299 и 1 490, кнопка ведёт ко входу', async ({ page }) => {
    await open(page, '/tariffs/')
    await dismissHints(page)
    await expect(page.locator('#root')).toContainText('299 ₽')
    await expect(page.locator('#root')).toContainText('1 490 ₽')
    await page.getByRole('link', { name: 'Попробовать Премиум' }).click()
    await expect(page.getByPlaceholder('name@mail.ru')).toBeVisible()
  })
})

test.describe('Старые и закрытые адреса', () => {
  const redirects = [
    ['/contact', /\/support/],
    ['/account', /\/login/],
    ['/account/subscription', /\/login/],
    ['/account/favorites', /\/login/],
    ['/restaurant/mouflon', /\/restaurants\/mouflon/],
    ['/restaurant/mouflon/menu', /\/restaurants\/mouflon\/menu/],
    ['/r/mouflon', /\/restaurants\/mouflon/],
    ['/r/mouflon/menu', /\/restaurants\/mouflon\/menu/],
    ['/app/zzz', /\/app\/catalog/],
    ['/partners/dashboard', /\/partners\/login/],
    ['/admin', /\/admin\/login/],
    ['/frank_by_basta-nikogda', /nikogda/]
  ]
  for (const [from, to] of redirects) {
    test(`${from} ведёт куда надо`, async ({ page }) => {
      await page.goto(from)
      await expect(page).toHaveURL(to)
      await seePage(page)
      await expect.poll(async () => (await page.locator('#root').innerText()).length).toBeGreaterThan(5)
    })
  }
})

test.describe('Когда сервер подводит', () => {
  test('каталог при ошибке сервера показывает сообщение, а не вечную загрузку', async ({ page }) => {
    await page.route(/\/restaurants\?/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"DB_ERROR"}' }))
    await page.goto('/catalog/')
    await seePage(page, 30_000)
    await expect(page.locator('#root')).toContainText(/не удалось|ошибк|попробуйте|повторить/i, { timeout: 30_000 })
  })

  test('меню при ошибке сервера показывает сообщение', async ({ page }) => {
    await page.route(/\/restaurants\/[^/]+\/menu\?/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"DB_ERROR"}' }))
    await page.goto(MENU)
    await seePage(page, 30_000)
    await expect(page.locator('#root')).toContainText(/не удалось|ошибк|попробуйте|повторить/i, { timeout: 30_000 })
  })

  test('медленный сервер: видно, что идёт загрузка, и страница доезжает', async ({ page }) => {
    await page.route(/\/restaurants\/[^/]+\/menu\?/, async (route) => { await new Promise((r) => setTimeout(r, 7000)); await route.continue() })
    await page.goto(MENU)
    await seePage(page, 30_000)
    expect((await page.locator('#root').innerText()).length, 'после заставки пустой экран').toBeGreaterThan(20)
    await expect(page.locator('h1').first()).toContainText('Mouflon', { timeout: 30_000 })
  })
})
