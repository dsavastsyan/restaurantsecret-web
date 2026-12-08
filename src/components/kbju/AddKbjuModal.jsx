import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import copy from './copy.ru.json'
import KbjuDone from './KbjuDone'
import KbjuModal from './KbjuModal'
import MenuSubmissionForm from './MenuSubmissionForm'

// Кнопка «Добавить КБЖУ» в шапке ресторана: меню именно этого ресторана.
export default function AddKbjuModal({ restaurantName, restaurantSlug, isOpen, onClose }) {
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!isOpen) setSent(false)
  }, [isOpen])

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <KbjuModal title={copy.add_title} onClose={onClose}>
      {sent ? (
        <KbjuDone title={copy.done_title} text={copy.done_text} />
      ) : (
        <>
          <p className="kbju-modal__text">{copy.add_text}</p>
          <MenuSubmissionForm
            source="restaurant_hero"
            restaurant={{ name: restaurantName, slug: restaurantSlug }}
            onDone={() => setSent(true)}
          />
        </>
      )}
    </KbjuModal>,
    document.body,
  )
}
