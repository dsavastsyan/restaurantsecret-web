import { Link } from 'react-router-dom'
import { COURSE_ENABLED, COURSE_PATHS } from '@/config/course'

// Вкладка «Тело по фактам» в шапке сайта. Пока флаг курса выключен (прод), вкладки нет.
export default function CourseNavLink({ current = false }) {
  if (!COURSE_ENABLED) return null
  return (
    <Link to={COURSE_PATHS.base} aria-current={current ? 'page' : undefined}>
      Тело по фактам
    </Link>
  )
}
