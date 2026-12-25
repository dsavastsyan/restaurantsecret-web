import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";

import { analytics } from "@/services/analytics";
import { getSubscriptionCheckoutLink } from "@/lib/subscriptionCta";

type Props = {
  className: string;
};

// Телефон: по «Войти» открывается окошко из двух путей: регистрация (тарифы и оплата) или вход.
// Предложение приложения показывается уже после оплаты, см. TrialStartedDialog.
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
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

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
              aria-label="Регистрация и вход"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="rs-entry__grab" aria-hidden="true" />
              <button type="button" className="rs-entry__close" onClick={close} aria-label="Закрыть">
                ×
              </button>
              <Link
                to={trialLink.to}
                state={trialLink.state}
                className="rs-entry__primary rs-entry__primary--first"
                onClick={() => {
                  analytics.track("cta_clicked", { location: "nav_entry", text: "Зарегистрироваться" });
                  close();
                }}
              >
                Зарегистрироваться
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
