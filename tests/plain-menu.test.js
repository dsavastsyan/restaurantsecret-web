import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isPlainMenusEnabledForFlags } from '../src/lib/featureFlags.js'
import {
  estimateBasisText,
  howCalculatedIngredients,
  plainMenuCounts,
  plainMenuToCategories,
  plainNoDataDishes,
  plainOfferToDish,
  plainWeightText,
  mergeEstimatedCategories,
  resolvePlainView,
  plainMenuNotice,
  splitPlainDrinks,
} from '../src/lib/plainMenu.js'
import { flattenMenuDishes, formatDishPriceRub } from '../src/lib/nutrition.js'

const hachapuri = {
  id: 'pofr_11',
  section: 'Хачапури',
  name: 'Аджарский хачапури',
  composition: 'Лодочка с сыром сулугуни',
  price_rub: 420,
  price_from: false,
  portion: { raw: 'M 265 г', g: 265, ml: null },
  kbju: {
    source: 'estimate',
    status: 'estimated',
    basis: 'per_portion',
    amount: 265,
    unit: 'g',
    kcal: 854.9,
    protein_g: 33.9,
    fat_g: 52.5,
    carbs_g: 58.6,
    macros_hidden: false,
    assumptions: 'Сливочное масло около 20 г на порцию',
    sources: ['справочник'],
    ingredients: [{ name: 'Тесто', grams_per_100: 45 }, { name: 'Сыр сулугуни', grams_per_100: 40 }],
  },
}
const kare = { ...hachapuri, id: 'pofr_12', name: 'Каре ягненка', portion: { raw: null, g: null, ml: null }, kbju: { ...hachapuri.kbju, basis: 'per_100g', amount: 100, kcal: 314.4 } }
const whisky = {
  ...hachapuri,
  id: 'pofr_13',
  name: 'Джеймесон',
  portion: { raw: '40 мл', g: null, ml: 40 },
  kbju: { ...hachapuri.kbju, unit: 'ml', amount: 40, kcal: 92.4, protein_g: null, fat_g: null, carbs_g: null, macros_hidden: true, ingredients: [] },
}
const mangal = { ...hachapuri, id: 'pofr_14', name: 'Мангал сет', composition: null, kbju: { source: 'estimate', status: 'no_data', reason: 'no_composition' } }
const plainMenu = {
  sections: [{ title: 'Хачапури', items: [hachapuri, kare] }, { title: 'Виски', items: [whisky] }],
  no_data: [mangal],
  counts: { total: 4, estimated: 3, no_data: 1 },
}

test('флаг plain_menus включается только явным true', () => {
  assert.equal(isPlainMenusEnabledForFlags({ plain_menus: true }), true)
  assert.equal(isPlainMenusEnabledForFlags({ plain_menus: 'true' }), false)
  assert.equal(isPlainMenusEnabledForFlags({}), false)
})

test('позиция с оценкой становится блюдом страницы с пометкой оценки', () => {
  const dish = plainOfferToDish(hachapuri, 'Хачапури')
  assert.equal(dish.isEstimate, true)
  assert.equal(dish.kcal, 854.9)
  assert.equal(dish.protein, 33.9)
  assert.equal(dish.price, 420)
  assert.equal(dish.ingredients, 'Лодочка с сыром сулугуни')
  assert.equal(dish.weightText, 'M 265 г')
  assert.equal(dish.estimate.basisText, 'Посчитали по составу, на порцию 265 г')
  assert.deepEqual(dish.estimate.ingredients, ['Тесто ≈119 г', 'Сыр сулугуни ≈106 г'])
})

test('без веса в меню подпись говорит «на 100 г, вес не указан»', () => {
  assert.equal(estimateBasisText(kare.kbju), 'Посчитали по составу, на 100 г, вес не указан')
  assert.deepEqual(howCalculatedIngredients(kare.kbju), ['Тесто ≈45 г', 'Сыр сулугуни ≈40 г'])
  assert.equal(plainWeightText(kare), null)
})

test('у напитков только калории', () => {
  const dish = plainOfferToDish(whisky, 'Виски')
  assert.equal(dish.kcal, 92.4)
  assert.equal(dish.protein, null)
  assert.equal(dish.estimate.macrosHidden, true)
  assert.equal(dish.estimate.basisText, 'Посчитали по составу, на порцию 40 мл')
})

test('категории и блок без КБЖУ', () => {
  const categories = plainMenuToCategories(plainMenu)
  assert.deepEqual(categories.map((c) => [c.name, c.dishes.length]), [['Хачапури', 2], ['Виски', 1]])
  const noData = plainNoDataDishes(plainMenu)
  assert.equal(noData[0].isEstimate, false)
  assert.equal(noData[0].kcal, null)
  assert.equal(noData[0].reasonText, 'КБЖУ не посчитали: в меню нет состава')
  assert.deepEqual(plainMenuCounts(plainMenu), { total: 4, estimated: 3, noData: 1, pending: 0 })
})

test('какое меню показывать', () => {
  assert.equal(resolvePlainView({ categories: [] }).mode, 'restaurant')
  assert.equal(resolvePlainView({ kbjuKind: 'estimated', plainMenu }).mode, 'estimated')
  // Вкладок нет: у ресторана с КБЖУ-меню блюда «по составу» идут в общий список.
  const mixed = resolvePlainView({ kbjuKind: 'restaurant', estimatedTab: plainMenu })
  assert.equal(mixed.mode, 'mixed')
  assert.equal(mixed.tabs, undefined)
  assert.ok(mixed.plainMenu.sections.length > 0)
  assert.equal(resolvePlainView({ kbjuKind: 'restaurant' }).mode, 'restaurant')
})

test('блюда по составу встают в общий список: в свой раздел после блюд ресторана или новым разделом', () => {
  const venueDish = (id, name) => ({ id, name, kcal: 300, protein: 10, fat: 10, carbs: 30 })
  const estDish = (id, name) => ({ id, name, isEstimate: true, kcal: 400 })
  const categories = [
    { name: 'Закуски', menuSection: 'food', dishes: [venueDish(1, 'Салат')] },
    { name: 'Супы', menuSection: 'food', dishes: [venueDish(2, 'Борщ')], groups: [{ ...venueDish(2, 'Борщ'), variants: [venueDish(2, 'Борщ')] }] },
  ]
  const merged = mergeEstimatedCategories(categories, [
    { name: 'Закуски', dishes: [estDish('p1', 'Хумус')] },
    { name: 'Супы', dishes: [estDish('p2', 'Харчо')] },
    { name: 'Хинкали', dishes: [estDish('p3', 'Хинкали с говядиной')] },
  ])
  assert.deepEqual(merged.map((category) => category.name), ['Закуски', 'Супы', 'Хинкали'])
  assert.deepEqual(merged[0].dishes.map((dish) => dish.name), ['Салат', 'Хумус'])
  assert.deepEqual(merged[1].groups.map((group) => group.name), ['Борщ', 'Харчо'])
  assert.equal(merged[1].groups[1].variants[0].isEstimate, true)
  assert.equal(merged[2].menuSection, 'food')
  assert.ok(merged.every((category) => (category.dishes || category.groups).every((dish) => dish.name)))
  // Исходные разделы не меняются.
  assert.equal(categories[0].dishes.length, 1)
  assert.equal(mergeEstimatedCategories(categories, []), categories)
  const flat = flattenMenuDishes({ categories: merged })
  assert.equal(flat.filter((dish) => dish.isEstimate).length, 3)
})

test('compact map keeps the KBJU kind for plain-menu restaurants', async () => {
  const { expandRestaurantMapPayload } = await import('../src/lib/restaurantMapPayload.js')
  const map = expandRestaurantMapPayload({
    format: 'compact',
    pointFields: ['locationId', 'restaurant', 'lat', 'lon'],
    restaurants: [
      { id: 1, slug: 'mouflon', name: 'Mouflon', kbjuKind: 'estimated' },
      { id: 2, slug: 'bruno', name: 'Bruno' },
    ],
    points: [[10, 0, 55.75, 37.6], [20, 1, 55.76, 37.61]],
  })
  assert.equal(map.items[0].kbjuKind, 'estimated')
  assert.equal('kbjuKind' in map.items[1], false)
})

test('меню без расчёта обещает КБЖУ, а меню без состава не обещает', () => {
  const pendingMenu = {
    sections: [],
    no_data: [
      { id: 'pofr_1', name: 'Борщ', section: 'Супы', kbju: { status: 'no_data', reason: 'not_estimated' } },
      { id: 'pofr_2', name: 'Сет', section: 'Сеты', kbju: { status: 'no_data', reason: 'no_composition' } },
    ],
    counts: { total: 2, estimated: 0, no_data: 2 },
  }
  assert.deepEqual(plainMenuCounts(pendingMenu), { total: 2, estimated: 0, noData: 2, pending: 1 })
  assert.deepEqual(plainNoDataDishes(pendingMenu).map((d) => [d.pending, d.reasonText]), [
    [true, 'Скоро добавим КБЖУ'],
    [false, 'КБЖУ не посчитали: в меню нет состава'],
  ])
  assert.equal(plainMenuNotice({ estimated: 0, pending: 1 }), 'Ресторан не поделился КБЖУ. Мы рассчитываем их и скоро добавим')
  assert.match(plainMenuNotice({ estimated: 3, pending: 1 }), /Для части блюд КБЖУ уже рассчитаны/)
  assert.match(plainMenuNotice({ estimated: 3, pending: 0 }), /посчитали его по составу/)
})

// Два меню у ресторана (13.12.2026, задача №119).
test('цена из обычного меню у КБЖУ-блюда с уверенной парой', () => {
  const menu = {
    categories: [{
      name: 'Супы',
      dishes: [
        { id: 1, name: 'Борщ', kcal: 300, plainOffer: { id: 'pofr_1', price_rub: 990, price_from: false, source: 'plain_menu' } },
        { id: 2, name: 'Пицца', kcal: 800, plainOffer: { id: 'pofr_2', price_rub: 700, price_from: true, source: 'plain_menu' } },
        { id: 3, name: 'Бургер', kcal: 900 },
        { id: 4, name: 'Салат', kcal: 200, price: 450, plainOffer: { price_rub: 999 } },
      ],
    }],
  }
  const [borsch, pizza, burger, salad] = flattenMenuDishes(menu)
  assert.equal(formatDishPriceRub(borsch), '990 ₽')
  assert.equal(formatDishPriceRub(pizza), 'от 700 ₽')
  assert.equal(formatDishPriceRub(burger), null)
  assert.equal(formatDishPriceRub(salad), '450 ₽')
})

test('напитки вкладки «По составу» уходят в отдельную группу, еда остаётся', () => {
  const drink = (id, section, extra = {}) => ({ ...whisky, id, section, is_drink: true, ...extra })
  const tab = {
    sections: [
      { title: 'Закуски', items: [{ ...hachapuri, is_drink: false }] },
      { title: 'Кофе', items: [drink('pofr_21', 'Кофе'), drink('pofr_22', 'Кофе')] },
      { title: 'Чай', items: [drink('pofr_23', 'Чай')] },
    ],
    no_data: [
      { ...mangal, is_drink: false },
      { ...mangal, id: 'pofr_24', name: 'Чай в чайнике', section: 'Чай', is_drink: true },
    ],
    counts: { total: 6, estimated: 4, no_data: 2, drinks: 4 },
  }
  const { food, drinkGroups, drinkCount } = splitPlainDrinks(tab)
  assert.deepEqual(food.sections.map((section) => section.title), ['Закуски'])
  assert.equal(food.no_data.length, 1)
  assert.equal(food.counts, undefined)
  assert.deepEqual(drinkGroups.map((group) => [group.title, group.dishes.length]), [['Кофе', 2], ['Чай', 2]])
  assert.equal(drinkCount, 4)
  assert.equal(drinkGroups[1].dishes[1].noData, true)
  assert.equal(drinkGroups[1].dishes[0].isEstimate, true)

  const view = resolvePlainView({ kbjuKind: 'restaurant', estimatedTab: tab })
  assert.equal(view.mode, 'mixed')
  assert.equal(view.drinkCount, 4)
})

test('меню без напитков во вкладке не получает пустую группу', () => {
  const { drinkGroups, drinkCount } = splitPlainDrinks(plainMenu)
  assert.deepEqual(drinkGroups, [])
  assert.equal(drinkCount, 0)
})
