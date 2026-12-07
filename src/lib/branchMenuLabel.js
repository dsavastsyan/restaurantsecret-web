const POSITION_FORMS = { one: 'позиция', few: 'позиции', many: 'позиций' }
const plural = new Intl.PluralRules('ru')

// A branch of a chain may have a menu without KBJU: show its size instead of «0 блюд с КБЖУ».
export function branchMenuLabel(location) {
  const withNutrition = Number(location?.dishesCount) || 0
  const positions = Number(location?.menuPositions) || 0
  if (!withNutrition && positions) {
    return `${positions} ${POSITION_FORMS[plural.select(positions)]} в меню`
  }
  return `${withNutrition} блюд с КБЖУ`
}
