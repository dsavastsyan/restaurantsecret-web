import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";

import { analytics } from "@/services/analytics";
import { getSubscriptionCheckoutLink } from "@/lib/subscriptionCta";

type Props = {
  className: string;
};

// Телефон: в шапке гостю не помещаются и «Войти», и «Попробовать бесплатно». Вместо них одна кнопка «Войти»,
// по нажатию окошко с двумя путями: пробный период (окно оформления) или вход для тех, у кого уже есть аккаунт.
export default function GuestEntryButton({ className }: Props) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const currentPath = location.pathname + location.search;
  const trialLink = getSubscriptionCheckoutLink(null, currentPath);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        onClick={() => {
          analytics.track("cta_clicked", { location: "nav", text: "Войти" });
          setOpen(true);
        }}
      >
        Войти
      </button>
      {open &&
        createPortal(
          <div className="rs-entry__backdrop" onClick={close}>
            <div
              className="rs-entry__sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="rs-entry-title"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="rs-entry__grab" aria-hidden="true" />
              <button type="button" className="rs-entry__close" onClick={close} aria-label="Закрыть">
                ×
              </button>
              <div className="rs-entry__logos" aria-hidden="true">
                <img className="rs-entry__logo" src="/assets/logo-64.png" width="48" height="48" alt="" />
                <img className="rs-entry__logo" src="/assets/anyeat-icon-120.png" width="48" height="48" alt="" />
              </div>
              <h2 className="rs-entry__title" id="rs-entry-title">
                Откройте RestaurantSecret и AnyEat
              </h2>
              <p className="rs-entry__text">3 дня бесплатно: весь каталог и дневник</p>
              <Link
                to={trialLink.to}
                state={trialLink.state}
                className="rs-entry__primary"
                onClick={() => {
                  analytics.track("cta_clicked", { location: "nav_entry", text: "Попробовать бесплатно" });
                  close();
                }}
              >
                Попробовать бесплатно
              </Link>
              <p className="rs-entry__login">
                Уже есть аккаунт?{" "}
                <Link
                  to="/login"
                  state={{ from: currentPath }}
                  onClick={() => {
                    analytics.track("cta_clicked", { location: "nav_entry", text: "Войти" });
                    close();
                  }}
                >
                  Войти
                </Link>
              </p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
