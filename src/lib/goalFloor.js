import { calculateGoal } from './goalCalc.js'

// Младше 18 лет и с ИМТ ниже 18,5 цель по калориям не ниже нормы, которая держит вес
// (решение Дарьи 25.12.2026). Ту же границу проверяет сервер (pd-api, lib/goal-floor.js).
export function calorieFloor(data) {
  const age = Number(data?.age)
  const weight = Number(data?.weight)
  const height = Number(data?.height)
  if (!(age > 0 && weight > 0 && height > 0)) return null
  if (age >= 18 && weight / (height / 100) ** 2 >= 18.5) return null

  return calculateGoal({
    // Пол не указан: женская формула даёт меньшую из двух границ.
    gender: data.gender === 'male' ? 'male' : 'female',
    age,
    weight,
    height,
    activityLevel: data.activity_level,
    goal: 'maintain_weight',
  }).expenditure
}

export function belowFloorMessage(floor) {
  return `Для этого плана норма не может быть ниже ${floor.toLocaleString('ru-RU')} ккал`
}
