// Обычные меню ресторанов (состав, цена, вес) с нашей оценкой КБЖУ по составу.
// Сервер отдаёт их в `/restaurants/:slug/menu?plain=1` только при флаге `plain_menus`:
// `plainMenu` — у ресторана без КБЖУ-меню, `estimatedTab` — блюда «По составу»
// у ресторана с КБЖУ-меню, они идут в общий список с бейджем. Контракт: product/solutions/plain-menus/API.md в корне RestSecret.
//
// Позиции с оценкой превращаются в обычные «блюда» страницы меню, чтобы поиск, фильтры
// по КБЖУ и сортировка работали без отдельной ветки (решение 27.11: фильтры учитывают
// оценки по умолчанию). Отличает их флаг `isEstimate`: плитка рисует их иначе.

const num = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const round = (value) => Math.round(value)

export function hasPlainMenu(plainMenu) {
  return Boolean(plainMenu && (plainMenu.sections?.length || plainMenu.no_data?.length))
}

// «M 265 г», «330/50/20/50 г» — как в меню ресторана; иначе «265 г» / «400 мл»; нет — null.
export function plainWeightText(offer) {
  const portion = offer?.portion || {}
  const grams = num(portion.g)
  const ml = num(portion.ml)
  if (portion.raw && (grams || ml)) return String(portion.raw)
  if (grams && grams > 0) return `${round(grams)} г`
  if (ml && ml > 0) return `${round(ml)} мл`
  return null
}

// Подпись под цифрами: на что посчитано. Без веса в меню оценка остаётся на 100 г.
export function estimateBasisText(kbju) {
  if (!kbju) return ''
  if (kbju.basis === 'per_portion') {
    const amount = num(kbju.amount)
    const unit = kbju.unit === 'ml' ? 'мл' : 'г'
    return amount ? `Посчитали по составу, на порцию ${round(amount)} ${unit}` : 'Посчитали по составу, на порцию'
  }
  if (kbju.basis === 'per_100ml') return 'Посчитали по составу, на 100 мл'
  return 'Посчитали по составу, на 100 г, вес не указан'
}

// «not_estimated»: расчёт впереди, обещаем его. «no_composition»: считать не из чего.
export const isPendingKbju = (kbju) => kbju?.reason === 'not_estimated'

export function noDataReasonText(kbju) {
  return isPendingKbju(kbju)
    ? 'Скоро добавим КБЖУ'
    : 'КБЖУ не посчитали: в меню нет состава'
}

// Плашка над меню ресторана, у которого есть только обычное меню.
export function plainMenuNotice({ estimated = 0, pending = 0 } = {}) {
  if (pending > 0) {
    return estimated > 0
      ? 'Ресторан не поделился КБЖУ. Для части блюд КБЖУ уже рассчитаны. Для остальных рассчитываем и скоро добавим'
      : 'Ресторан не поделился КБЖУ. Мы рассчитываем их и скоро добавим'
  }
  return 'Ресторан не поделился КБЖУ. Мы посчитали его по составу и весу из меню, поэтому цифры примерные'
}

// Строки для блока «Как посчитали»: продукты с граммами на эту порцию
// (или на 100 г, если вес в меню не указан).
export function howCalculatedIngredients(kbju) {
  const ingredients = Array.isArray(kbju?.ingredients) ? kbju.ingredients : []
  const amount = kbju?.basis === 'per_portion' ? num(kbju.amount) : 100
  return ingredients
    .filter((item) => item?.name)
    .map((item) => {
      const per100 = num(item.grams_per_100)
      const grams = per100 !== null && amount ? round((per100 * amount) / 100) : null
      return grams ? `${item.name} ≈${grams} г` : item.name
    })
}

export function plainOfferToDish(offer, sectionTitle) {
  const kbju = offer?.kbju || {}
  const estimated = kbju.status === 'estimated'
  const macrosHidden = Boolean(kbju.macros_hidden)
  const grams = num(offer?.portion?.g)
  return {
    id: offer?.id,
    name: offer?.name || '',
    category: sectionTitle || offer?.section || 'Меню',
    description: offer?.composition || '',
    ingredients: offer?.composition || '',
    price: num(offer?.price_rub),
    priceFrom: Boolean(offer?.price_from),
    weight: grams,
    kcal: estimated ? num(kbju.kcal) : null,
    protein: estimated && !macrosHidden ? num(kbju.protein_g) : null,
    fat: estimated && !macrosHidden ? num(kbju.fat_g) : null,
    carbs: estimated && !macrosHidden ? num(kbju.carbs_g) : null,
    isEstimate: estimated,
    plainOffer: offer,
    weightText: plainWeightText(offer),
    estimate: estimated
      ? {
        basis: kbju.basis,
        basisText: estimateBasisText(kbju),
        macrosHidden,
        assumptions: kbju.assumptions || '',
        sources: Array.isArray(kbju.sources) ? kbju.sources : [],
        ingredients: howCalculatedIngredients(kbju),
      }
      : null,
  }
}

// Меню в форме, которую понимает страница (categories → dishes), из обычного меню.
export function plainMenuToCategories(plainMenu) {
  const sections = Array.isArray(plainMenu?.sections) ? plainMenu.sections : []
  return sections
    .map((section) => {
      const title = section?.title || 'Меню'
      return {
        name: title,
        dishes: (section?.items || []).map((offer) => plainOfferToDish(offer, title)),
      }
    })
    .filter((category) => category.dishes.length)
}

export function plainNoDataDishes(plainMenu) {
  return (Array.isArray(plainMenu?.no_data) ? plainMenu.no_data : [])
    .map((offer) => ({
      ...plainOfferToDish(offer, offer?.section),
      pending: isPendingKbju(offer?.kbju),
      reasonText: noDataReasonText(offer?.kbju),
    }))
}

export function plainMenuCounts(plainMenu) {
  const estimated = num(plainMenu?.counts?.estimated)
    ?? (plainMenu?.sections || []).reduce((total, section) => total + (section?.items?.length || 0), 0)
  const noData = num(plainMenu?.counts?.no_data) ?? (plainMenu?.no_data?.length || 0)
  const pending = (plainMenu?.no_data || []).filter((offer) => isPendingKbju(offer?.kbju)).length
  return { total: num(plainMenu?.counts?.total) ?? estimated + noData, estimated, noData, pending }
}

// Вкладка «По составу»: напитки (`is_drink`) уходят из разделов в одну группу
// «Напитки и бар» в конце, чтобы сотни позиций бара не закрывали блюда.
// Возвращает меню без напитков и группы напитков по разделам, порядок разделов сохраняется.
export function splitPlainDrinks(plainMenu) {
  const sections = Array.isArray(plainMenu?.sections) ? plainMenu.sections : []
  const noData = Array.isArray(plainMenu?.no_data) ? plainMenu.no_data : []
  const groups = new Map()
  const group = (title) => {
    const key = title || 'Напитки'
    if (!groups.has(key)) groups.set(key, { title: key, dishes: [] })
    return groups.get(key)
  }

  const foodSections = sections
    .map((section) => {
      const items = []
      for (const offer of section?.items || []) {
        if (offer?.is_drink) group(section?.title || offer?.section).dishes.push(plainOfferToDish(offer, section?.title))
        else items.push(offer)
      }
      return { ...section, items }
    })
    .filter((section) => section.items.length)

  const foodNoData = []
  for (const offer of noData) {
    if (offer?.is_drink) {
      group(offer?.section).dishes.push({
        ...plainOfferToDish(offer, offer?.section),
        noData: true,
        pending: isPendingKbju(offer?.kbju),
        reasonText: noDataReasonText(offer?.kbju),
      })
    } else {
      foodNoData.push(offer)
    }
  }

  const drinkGroups = Array.from(groups.values())
  return {
    food: { ...plainMenu, sections: foodSections, no_data: foodNoData, counts: undefined },
    drinkGroups,
    drinkCount: drinkGroups.reduce((total, item) => total + item.dishes.length, 0),
  }
}

// Блюда «По составу» встают в тот же список, что блюда КБЖУ-меню: в раздел с тем же
// названием — после блюд ресторана, иначе отдельным разделом в конце (решение 13.12).
// Бейдж «от ресторана» / «по составу» различает их на карточке. Оценённые блюда получают
// `menuSection: 'food'`, чтобы переключатель «Еда / Напитки» страницы остался на месте.
export function mergeEstimatedCategories(categories, estimatedCategories) {
  const base = Array.isArray(categories) ? categories : []
  const extra = Array.isArray(estimatedCategories) ? estimatedCategories : []
  if (!extra.length) return base
  const merged = base.map((category) => ({ ...category }))
  const byName = new Map(merged.map((category) => [category.name, category]))
  for (const category of extra) {
    const dishes = (category.dishes || []).map((dish) => ({ ...dish, menuSection: 'food' }))
    const target = byName.get(category.name)
    if (!target) {
      const added = { name: category.name, menuSection: 'food', dishes }
      merged.push(added)
      byName.set(added.name, added)
      continue
    }
    // Страница читает и `groups` (карточки с вариантами), и `dishes` (фильтр по составу): кладём в оба.
    if (Array.isArray(target.groups)) {
      target.groups = [...target.groups, ...dishes.map((dish) => ({ ...dish, variants: [dish], hasVariants: false, variantCount: 1 }))]
    }
    if (Array.isArray(target.dishes) || !Array.isArray(target.groups)) target.dishes = [...(target.dishes || []), ...dishes]
  }
  return merged
}

// Какое меню показывать: своё КБЖУ ресторана, обычное меню или оба в одном списке.
// kbjuKind 'estimated' — у ресторана только обычное меню; 'mixed' — КБЖУ-меню и estimatedTab.
export function resolvePlainView(raw) {
  const kbjuKind = raw?.kbjuKind
  if (kbjuKind === 'estimated' && hasPlainMenu(raw?.plainMenu)) {
    return { mode: 'estimated', plainMenu: raw.plainMenu }
  }
  if (hasPlainMenu(raw?.estimatedTab)) {
    const { food, drinkGroups, drinkCount } = splitPlainDrinks(raw.estimatedTab)
    return { mode: 'mixed', plainMenu: food, drinkGroups, drinkCount }
  }
  return { mode: 'restaurant', plainMenu: null }
}
