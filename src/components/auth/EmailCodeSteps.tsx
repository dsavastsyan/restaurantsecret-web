// Шаги «почта» и «код» в едином стиле: используются страницей входа и окном «Вход и подписка».
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import ServiceUnavailable from "@/components/ServiceUnavailable.jsx";
import type { useEmailCodeAuth } from "@/hooks/useEmailCodeAuth";
import "./auth-ui.css";

export type EmailCodeAuth = ReturnType<typeof useEmailCodeAuth>;

const shouldAutoFocus = () =>
  typeof window !== "undefined" && Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches);

// Текст согласий дословно с действующего сайта; из галочки 1 убрана реклама по заключению Глеба (03.12.2026).
export function ConsentBlock({ auth }: { auth: EmailCodeAuth }) {
  return (
    <div className="rsa-consent">
      <label className="rsa-check">
        <input
          type="checkbox"
          checked={auth.pdnConsent}
          onChange={(event) => auth.setPdnConsent(event.target.checked)}
          disabled={auth.loading}
        />
        <span>
          Даю согласие на{" "}
          <a href="https://restaurantsecret.ru/legal/pdn-consent.pdf" target="_blank" rel="noopener noreferrer">
            обработку персональных данных
          </a>
        </span>
      </label>
      <label className="rsa-check">
        <input
          type="checkbox"
          checked={auth.marketingConsent}
          onChange={(event) => auth.setMarketingConsent(event.target.checked)}
          disabled={auth.loading}
        />
        <span>Хочу получать от AnyEat персональные рекомендации, полезные материалы и рекламные предложения.</span>
      </label>
    </div>
  );
}

export function LegalLine() {
  return (
    <p className="rsa-legal">
      Продолжая, Вы принимаете{" "}
      <a href="https://restaurantsecret.ru/legal" target="_blank" rel="noopener noreferrer">
        Пользовательское соглашение
      </a>
      . Обработка персональных данных осуществляется в соответствии с{" "}
      <a href="https://restaurantsecret.ru/privacy" target="_blank" rel="noopener noreferrer">
        Политикой конфиденциальности
      </a>
      .
    </p>
  );
}

export function AuthAlert({ auth, onRetry }: { auth: EmailCodeAuth; onRetry: () => void }) {
  if (auth.serviceError) return <ServiceUnavailable onRetry={onRetry} />;
  if (!auth.errorMessage) return null;
  return (
    <div className="rsa-alert" role="alert">
      {auth.errorMessage}
    </div>
  );
}

export function EmailStep({
  auth,
  children,
  submitLabel = "Получить код",
}: {
  auth: EmailCodeAuth;
  children?: ReactNode;
  submitLabel?: string;
}) {
  const consentRef = useRef<HTMLDivElement | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void auth.sendCode();
    // Галочка стоит под кнопкой и на телефоне уходит за край экрана: показываем её вместе с подсказкой.
    if (!auth.pdnConsent) {
      requestAnimationFrame(() => consentRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  };
  return (
    <form className="rsa-form" onSubmit={submit} noValidate>
      {children}
      <label className="rsa-label" htmlFor="rsa-email">
        Ваша почта
      </label>
      <input
        id="rsa-email"
        type="email"
        className="rsa-input"
        placeholder="name@mail.ru"
        value={auth.email}
        onChange={(event) => auth.setEmail(event.target.value)}
        autoComplete="email"
        autoFocus={shouldAutoFocus()}
        disabled={auth.loading}
        aria-invalid={auth.hasError}
      />
      <AuthAlert auth={auth} onRetry={() => void auth.sendCode()} />
      <button type="submit" className="rsa-button" disabled={auth.loading}>
        {auth.loading ? "Отправляем код…" : submitLabel}
      </button>
      <LegalLine />
      <div ref={consentRef}>
        <ConsentBlock auth={auth} />
      </div>
    </form>
  );
}

export function CodeStep({ auth, submitLabel = "Подтвердить" }: { auth: EmailCodeAuth; submitLabel?: string }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (shouldAutoFocus()) inputRef.current?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void auth.verifyCode();
  };
  const resendLabel = auth.rateLimited
    ? "Повторная отправка временно заблокирована"
    : auth.timer > 0
      ? `Отправить ещё раз через ${auth.timer} с`
      : "Отправить код ещё раз";

  return (
    <form className="rsa-form" onSubmit={submit} noValidate>
      <p className="rsa-sent">
        Код отправили на <b>{auth.email.trim()}</b>.{" "}
        <button type="button" className="rsa-link" onClick={auth.backToEmail} disabled={auth.loading}>
          Не та почта?
        </button>
      </p>
      <label className="rsa-label" htmlFor="rsa-code">
        Введите код из письма
      </label>
      <input
        id="rsa-code"
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        className="rsa-input rsa-input--code"
        placeholder="000000"
        maxLength={6}
        value={auth.code}
        onChange={(event) => auth.setCode(event.target.value)}
        disabled={auth.loading || auth.rateLimited}
        aria-invalid={auth.hasError}
      />
      <AuthAlert auth={auth} onRetry={() => void auth.verifyCode()} />
      <button type="submit" className="rsa-button" disabled={auth.loading || auth.rateLimited}>
        {auth.loading ? "Проверяем…" : submitLabel}
      </button>
      <button
        type="button"
        className="rsa-link rsa-link--block"
        onClick={auth.resend}
        disabled={auth.loading || auth.timer > 0 || auth.rateLimited}
      >
        {resendLabel}
      </button>
      <p className="rsa-hint">
        Письма нет? Загляните в «Спам» и «Промоакции». Код приходит с адреса noreply@restaurantsecret.ru
      </p>
    </form>
  );
}
