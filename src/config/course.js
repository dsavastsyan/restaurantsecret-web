// Флаг курса «Тело по фактам»: вкладка в шапке и маршруты /telo-po-faktam*.
// По умолчанию включён в dev, на staging и PR-превью (сборки с VITE_DEPLOY_ENV=preview), на проде выключен.
// Принудительно: VITE_COURSE_ENABLED=true включает, VITE_COURSE_ENABLED=false выключает в любом окружении.
export function resolveCourseEnabled(env = {}) {
  if (env.VITE_COURSE_ENABLED === 'true') return true
  if (env.VITE_COURSE_ENABLED === 'false') return false
  return env.VITE_DEPLOY_ENV === 'preview' || env.DEV === true
}

const viteEnv = typeof import.meta !== 'undefined' ? (import.meta.env ?? {}) : {}

export const COURSE_ENABLED = resolveCourseEnabled(viteEnv)

export const COURSE_BASE_PATH = '/telo-po-faktam'
export const COURSE_PATHS = {
  base: COURSE_BASE_PATH,
  tariffs: `${COURSE_BASE_PATH}#tariffs`,
  free: `${COURSE_BASE_PATH}/free`,
  learn: `${COURSE_BASE_PATH}/learn`,
  lesson: (id) => `${COURSE_BASE_PATH}/learn/${id}`,
}
