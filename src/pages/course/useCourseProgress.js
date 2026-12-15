import { useCallback, useEffect, useState } from 'react'
import { PROGRESS_STORAGE_KEY, readProgress, toggleLessonDone, writeProgress } from '@/lib/course'

function getStorage() {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

// Прогресс «пройдено» хранится только в localStorage этого браузера: входа и сервера в первой версии нет.
export default function useCourseProgress() {
  const [done, setDone] = useState(() => readProgress(getStorage()))

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== PROGRESS_STORAGE_KEY) return
      setDone(readProgress(getStorage()))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggle = useCallback((lessonId) => {
    setDone((prev) => {
      const next = toggleLessonDone(prev, lessonId)
      writeProgress(getStorage(), next)
      return next
    })
  }, [])

  const reset = useCallback(() => {
    writeProgress(getStorage(), [])
    setDone([])
  }, [])

  return { done, toggle, reset }
}
