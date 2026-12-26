// Окно «Вход и подписка»: почта, код, тариф, оплата. Одним компонентом: окно поверх страницы и отдельная страница.
// Порядок запросов тот же, что был между /login и /account/subscription (pd-api не меняется).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PD_API_BASE } from "@/config/api";
import { apiGet, isUnauthorizedError } from "@/lib/api";
import { fetchSubscriptionPrices, formatRub, resetSubscriptionPricesCache, trialDaysLabel } from "@/lib/subscriptionPrices.js";
import { paymentConditions, resolvePayMode, retryOffer, withRetryPrice } from "@/lib/subscribeFlow.js";
import { useEmailCodeAuth } from "@/hooks/useEmailCodeAuth";
import { useSubscribePayment, type PayPlan } from "@/hooks/useSubscribePayment";
import { analytics } from "@/services/analytics";
import { ANYEAT_SITE_URL, APP_STORE_URL, RUSTORE_URL, trackAnyEatStoreClick } from "@/components/AnyEatLaunchModal";
import { visitorDevice } from "@/lib/appLinks.js";
import { selectAccessToken, selectLogout, useAuth } from "@/store/auth";
import { CodeStep, EmailStep } from "./EmailCodeSteps";
import "./auth-ui.css";

type Prices = { monthly: number; annual: number; trialDays: number | null } | null;
type Variant = "modal" | "page";
type Mode = "loading" | "active" | "store" | "trial" | "paid";

// Состав подписки тот же, что на странице тарифов (pages/Tariffs.jsx).
const BENEFITS = [
  "Все рестораны с КБЖУ",
  "Дневник питания, сканер продуктов",
  "Подбор рациона по Вашим предпочтениям",
  "Ввод продуктов по фразе или фото",
  "Рецепты",
];

// «AnyEat» в строке про приложение: iPhone уходит в App Store, Android видит инструкцию, компьютер идёт на anyeat.ru.
function AppLink({ onAndroid }: { onAndroid: () => void }) {
  const device = visitorDevice();
  if (device === "android") {
    return (
      <button type="button" className="rsa-link rsa-benefits__app" onClick={onAndroid}>
        AnyEat
      </button>
    );
  }
  return (
    <a
      className="rsa-benefits__app"
      href={device === "ios" ? APP_STORE_URL : ANYEAT_SITE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        if (device === "ios") trackAnyEatStoreClick("appstore", "subscribe_window");
      }}
    >
      AnyEat
    </a>
  );
}

function Benefits() {
  const [androidHelp, setAndroidHelp] = useState(false);
  return (
    <section className="rsa-benefits" aria-labelledby="rsa-benefits-title">
      <h3 id="rsa-benefits-title">Что входит в подписку</h3>
      <ul>
        {BENEFITS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p>
        <img src="/assets/anyeat-icon-120.png" alt="" width={28} height={28} />
        <span>
          Все возможности открываются в приложении <AppLink onAndroid={() => setAndroidHelp((open) => !open)} />
        </span>
      </p>
      {androidHelp && (
        <div className="rsa-benefits__android">
          <ol>
            <li>Скачайте файл приложения</li>
            <li>Откройте его из уведомления или из «Загрузок»</li>
            <li>Если телефон спросит, разрешите установку из этого источника и нажмите «Установить»</li>
          </ol>
          <a
            className="rsa-button"
            href={RUSTORE_URL}
            onClick={() => trackAnyEatStoreClick("rustore", "subscribe_window")}
          >
            Скачать для Android
          </a>
        </div>
      )}
    </section>
  );
}

type Props = {
  variant: Variant;
  returnTo?: string | null;
  onClose: () => void;
};

function PlanPicker({
  plan,
  onChange,
  prices,
  showTrial,
}: {
  plan: PayPlan;
  onChange: (plan: PayPlan) => void;
  prices: Prices;
  showTrial: boolean;
}) {
  const trial = showTrial ? trialDaysLabel(prices) : "";
  const perMonth = prices ? Math.round(prices.annual / 12) : null;
  return (
    <div className="rsa-plans" role="radiogroup" aria-label="Тариф">
      <button
        type="button"
        role="radio"
        aria-checked={plan === "monthly"}
        className={`rsa-plan ${plan === "monthly" ? "rsa-plan--on" : ""}`}
        onClick={() => onChange("monthly")}
      >
        <span className="rsa-plan__name">Месяц</span>
        <span className="rsa-plan__price">{prices ? `${formatRub(prices.monthly)}/мес` : "—"}</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={plan === "annual"}
        className={`rsa-plan ${plan === "annual" ? "rsa-plan--on" : ""}`}
        onClick={() => onChange("annual")}
      >
        <span className="rsa-plan__badge">Самый выгодный</span>
        <span className="rsa-plan__name">Год</span>
        <span className="rsa-plan__price">{prices ? `${formatRub(prices.annual)}/год` : "—"}</span>
        {perMonth ? <span className="rsa-plan__sub">{formatRub(perMonth)}/мес</span> : null}
      </button>
      {trial ? <p className="rsa-plans__trial">{trial} бесплатно</p> : null}
    </div>
  );
}

export default function SubscribeFlow({ variant, returnTo, onClose }: Props) {
  const token = useAuth(selectAccessToken);
  const logout = useAuth(selectLogout);
  const source = variant === "modal" ? "subscribe_modal" : "subscribe_page";
  const [prices, setPrices] = useState<Prices>(null);
  const [pricesFailed, setPricesFailed] = useState(false);
  const [pricesTry, setPricesTry] = useState(0);
  const [plan, setPlan] = useState<PayPlan>("annual");
  const [mode, setMode] = useState<Mode>("loading");
  const [retry, setRetry] = useState<{ plan: PayPlan; price: number } | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [statusTry, setStatusTry] = useState(0);
  const wasGuest = useRef(!token);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const auth = useEmailCodeAuth({ source, onAuthenticated: () => undefined });

  useEffect(() => {
    analytics.track("subscribe_modal_opened", { source_page: source, return_to: returnTo || undefined });
    analytics.reachGoal("subscribe_modal_opened");
    // Один раз при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPricesFailed(false);
    fetchSubscriptionPrices(PD_API_BASE).then((value: Prices) => {
      if (cancelled) return;
      setPrices(value);
      setPricesFailed(!value);
    });
    return () => {
      cancelled = true;
    };
  }, [pricesTry]);

  useEffect(() => {
    setRetry(null);
    if (!token) {
      setMode("loading");
      return;
    }
    let cancelled = false;
    setStatusFailed(false);
    setMode("loading");
    apiGet<{
      status?: string | null;
      plan?: string | null;
      retry_pay_price_rub?: number | null;
      expires_at?: string | null;
      entitlement?: { active?: boolean; subscription_source?: string | null } | null;
    }>("/api/subscriptions/status", token)
      .then((res) => {
        if (cancelled) return;
        const offer = retryOffer(res) as { plan: PayPlan; price: number } | null;
        setRetry(offer);
        if (offer) setPlan(offer.plan);
        setMode(resolvePayMode(res));
      })
      .catch((err) => {
        if (cancelled) return;
        if (isUnauthorizedError(err)) logout();
        else setStatusFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, statusTry, logout]);

  const onUnauthorized = useCallback(() => logout(), [logout]);
  const payment = useSubscribePayment({ token: token || null, returnTo, source, onUnauthorized });

  // Окно: Escape закрывает, страница под окном не прокручивается, фокус уходит в окно.
  useEffect(() => {
    if (variant !== "modal") return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose, variant]);

  const isTrial = mode === "trial";
  const ownPrices = withRetryPrice(prices, retry) as Prices;
  const conditions = token ? paymentConditions({ plan, trial: isTrial, prices: ownPrices }) : null;

  let body;
  if (!token) {
    const isCodeStep = auth.step === "code";
    body = (
      <>
        <h2 className="rsa-title" id="rsa-flow-title">
          {isCodeStep ? "Введите код из письма" : "Вход или регистрация"}
        </h2>
        {/* Тарифы и пробный период показываем после кода: гость сначала оставляет почту. */}
        {!isCodeStep && <Benefits />}
        {isCodeStep ? <CodeStep auth={auth} submitLabel="Подтвердить" /> : <EmailStep auth={auth} />}
      </>
    );
  } else if (statusFailed) {
    body = (
      <>
        <h2 className="rsa-title" id="rsa-flow-title">
          Не удалось загрузить данные
        </h2>
        <p className="rsa-note">Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.</p>
        <button type="button" className="rsa-button" onClick={() => setStatusTry((n) => n + 1)}>
          Повторить
        </button>
      </>
    );
  } else if (mode === "loading") {
    body = (
      <>
        <h2 className="rsa-title" id="rsa-flow-title">
          Загружаем…
        </h2>
        <div className="rsa-skeleton" aria-hidden="true" />
      </>
    );
  } else if (mode === "store") {
    body = (
      <>
        <h2 className="rsa-title" id="rsa-flow-title">
          Подписка уже действует
        </h2>
        <p className="rsa-note">Оплачивать подписку на сайте не нужно. Один и тот же аккаунт работает в приложении и на сайте</p>
        <button type="button" className="rsa-button" onClick={onClose}>
          Вернуться
        </button>
        <Link className="rsa-link rsa-link--block" to="/account/subscription" replace>
          Открыть кабинет
        </Link>
      </>
    );
  } else if (mode === "active") {
    body = (
      <>
        <h2 className="rsa-title" id="rsa-flow-title">
          Подписка уже активна
        </h2>
        <p className="rsa-note">Всё работает, оплачивать ничего не нужно. Управлять подпиской можно в кабинете.</p>
        <button type="button" className="rsa-button" onClick={onClose}>
          Вернуться
        </button>
        <Link className="rsa-link rsa-link--block" to="/account/subscription" replace>
          Открыть кабинет
        </Link>
      </>
    );
  } else {
    body = (
      <>
        {wasGuest.current && (
          <div className="rsa-toast" role="status">
            <span aria-hidden="true">✓</span> Почта подтверждена
          </div>
        )}
        <h2 className="rsa-title" id="rsa-flow-title">
          {isTrial ? "Начните бесплатно" : "Оформление подписки"}
        </h2>
        <Benefits />
        <PlanPicker plan={plan} onChange={setPlan} prices={ownPrices} showTrial={isTrial} />
        {conditions ? (
          <>
            {/* Условия автопродления до привязки карты (требование Глеба 03.12.2026, п. 2): снять можно одной правкой. */}
            <p className="rsa-conditions">
              {conditions.text}{" "}
              <a href="https://restaurantsecret.ru/legal" target="_blank" rel="noopener noreferrer">
                Пользовательское соглашение
              </a>
            </p>
            {payment.error && (
              <div className="rsa-alert" role="alert">
                {payment.error}
              </div>
            )}
            <button
              type="button"
              className="rsa-button"
              disabled={payment.busy}
              onClick={() => void payment.pay(plan, isTrial)}
            >
              {payment.busy ? "Переходим к оплате…" : conditions.button}
            </button>
            <p className="rsa-hint">Оплата на защищённой странице ЮKassa.</p>
          </>
        ) : (
          <>
            <p className="rsa-alert" role="alert">
              Не удалось загрузить цену и условия. Без них оплату не начинаем.
            </p>
            <button
              type="button"
              className="rsa-button"
              onClick={() => {
                resetSubscriptionPricesCache();
                setPricesTry((n) => n + 1);
              }}
            >
              Повторить
            </button>
          </>
        )}
      </>
    );
  }

  const content = (
    <div
      className={`rsa-card rsa-card--flow ${variant === "modal" ? "rsa-card--modal" : ""}`}
      ref={dialogRef}
      tabIndex={-1}
      role={variant === "modal" ? "dialog" : undefined}
      aria-modal={variant === "modal" ? true : undefined}
      aria-labelledby="rsa-flow-title"
    >
      <button type="button" className="rsa-close" onClick={onClose} aria-label="Закрыть">
        ×
      </button>
      {body}
    </div>
  );

  if (variant === "modal") {
    return (
      <div
        className="rsa-theme rsa-overlay"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        {content}
      </div>
    );
  }
  return <div className="rsa-theme rsa-page rsa-page--flow">{content}</div>;
}
