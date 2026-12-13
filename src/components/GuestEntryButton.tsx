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
              aria-label="Вход"
              onClick={(event) => event.stopPropagation()}
            >
              <button type="button" className="rs-entry__close" onClick={close} aria-label="Закрыть">
                ×
              </button>
              <Link
                to={trialLink.to}
                state={trialLink.state}
                className="rs-entry__btn rs-entry__btn--primary"
                onClick={() => {
                  analytics.track("cta_clicked", { location: "nav_entry", text: "Попробовать бесплатно" });
                  close();
                }}
              >
                Попробовать бесплатно
              </Link>
              <Link
                to="/login"
                state={{ from: currentPath }}
                className="rs-entry__btn rs-entry__btn--secondary"
                onClick={() => {
                  analytics.track("cta_clicked", { location: "nav_entry", text: "Войти" });
                  close();
                }}
              >
                Уже есть аккаунт? Войти
              </Link>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
