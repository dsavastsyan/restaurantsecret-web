import { useEffect, useRef } from 'react'

import './kbju.css'

// Окно в том же виде, что и «Меню устарело»: общие классы feedback-modal.
export default function KbjuModal({ title, onClose, children }) {
  const dialogRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const handleKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.()
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <div
      className="feedback-modal__backdrop"
      onClick={(event) => {
        event.stopPropagation()
        // Только клик по самому фону: выделение текста, уехавшее за край, окно не закрывает.
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        ref={dialogRef}
        className="feedback-modal kbju-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="feedback-modal__header">
          <h4 className="feedback-modal__title">{title}</h4>
          <button type="button" className="feedback-modal__close" aria-label="Закрыть" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
