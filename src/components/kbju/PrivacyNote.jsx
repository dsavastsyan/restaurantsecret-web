// Та же фраза и ссылка, что под формой входа (LegalLine в EmailCodeSteps).
export default function PrivacyNote() {
  return (
    <p className="kbju-form__notice">
      Обработка персональных данных осуществляется в соответствии с{' '}
      <a href="/privacy" target="_blank" rel="noopener noreferrer">
        Политикой конфиденциальности
      </a>
    </p>
  )
}
