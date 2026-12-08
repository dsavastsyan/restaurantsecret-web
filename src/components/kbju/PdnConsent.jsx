import { useState } from 'react'

import { hasStoredPdnConsent, pdnConsentState, rememberPdnConsent } from '@/lib/pdnConsent'
import { useAuth } from '@/store/auth'

export function usePdnConsent(contact) {
  const isLoggedIn = useAuth((state) => Boolean(state.accessToken))
  const [stored] = useState(() => hasStoredPdnConsent())
  const [checked, setChecked] = useState(false)
  const state = pdnConsentState({ contact, isLoggedIn, stored, checked })

  return {
    ...state,
    checked,
    setChecked,
    // Вызывать только после успешной отправки.
    remember: () => {
      if (state.fields.pdn_consent) rememberPdnConsent()
    },
  }
}

// Текст и ссылка дословно как у первой галочки формы входа (ConsentBlock в EmailCodeSteps).
export default function PdnConsent({ consent }) {
  if (!consent.ask) return null
  return (
    <label className={`kbju-consent${consent.checked ? ' is-checked' : ''}`}>
      <input
        type="checkbox"
        checked={consent.checked}
        onChange={(event) => consent.setChecked(event.target.checked)}
        required
      />
      <span>
        Даю согласие на{' '}
        <a href="https://restaurantsecret.ru/legal/pdn-consent.pdf" target="_blank" rel="noopener noreferrer">
          обработку персональных данных
        </a>
      </span>
    </label>
  )
}
