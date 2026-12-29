import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { CookieSettingsModal } from './CookieSettingsModal'
import TelegramFooterLink from './TelegramFooterLink'
import { useGiftSales } from '@/lib/gifts'

export default function Footer() {
  const giftSales = useGiftSales()
  const year = 2026
  const [isCookieModalOpen, setIsCookieModalOpen] = useState(false)

  return (
    <>
      <footer className="site-footer" role="contentinfo">
        <div className="container site-footer__inner">
          <nav className="site-footer__nav" aria-label="Нижняя навигация">
            <Link to="/legal" className="site-footer__link">
              Пользовательское соглашение
            </Link>
            <Link to="/privacy" className="site-footer__link">
              Политика конфиденциальности
            </Link>
            <Link to="/how-it-works" className="site-footer__link">
              Как работает
            </Link>
            <Link to="/articles/" className="site-footer__link">
              Статьи
            </Link>
            <Link to="/tariffs" className="site-footer__link">
              Тарифы
            </Link>
            {giftSales && <Link to="/gift" className="site-footer__link">Подарить подписку</Link>}
            <Link to="/licenses" className="site-footer__link">
              Лицензии
            </Link>

            <button
              type="button"
              onClick={() => setIsCookieModalOpen(true)}
              className="site-footer__link"
              style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', cursor: 'pointer' }}
            >
              Настройки cookies
            </button>

            <Link to="/support" className="site-footer__link">
              Контакты и поддержка
            </Link>

            <Link to="/feedback" className="site-footer__link">
              Оставить отзыв
            </Link>

            <TelegramFooterLink className="site-footer__social-link" />
          </nav>

          <div className="site-footer__meta">
            <span className="site-footer__copy">© {year} AnyEat</span>
            <span className="site-footer__dot" aria-hidden="true">•</span>
            <span className="site-footer__legal">Самозанятое лицо (НПД), Савастьян Дарья, ИНН 771007750946</span>
          </div>
        </div>
      </footer>

      <CookieSettingsModal
        isOpen={isCookieModalOpen}
        onClose={() => setIsCookieModalOpen(false)}
      />
    </>
  )
}
