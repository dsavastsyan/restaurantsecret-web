import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_SCREENS, appUrlForDevice } from "./appScreens";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiGet, apiPost, quotePromo, redeemPromo, isUnauthorizedError, PromoQuote, attachPaymentMethod, syncTrialPayment } from "@/lib/api";
import { paymentAttribution } from "@/lib/paymentAttribution";
import { useAuth } from "@/store/auth";
import {
  selectHasActiveSub,
  selectSetHasSubscriptionHistory,
  selectSetHasActiveSub,
  useSubscriptionStore,
} from "@/store/subscription";
import SubscriptionPlans from "@/components/subscription/SubscriptionPlans";
import { analytics } from "@/services/analytics";
import { showSubscriptionError, showSubscriptionPending, showSubscriptionSuccess, showTrialDeclined } from "@/lib/subscriptionFeedback";
import { openTrialStarted } from "@/lib/trialStarted";
import { visitorDevice } from "@/lib/appLinks.js";
import ServiceUnavailable from "@/components/ServiceUnavailable.jsx";
import { isServiceUnavailableError } from "@/lib/serviceUnavailable.js";
import {
  forgetSubscriptionReturnTo,
  readSubscriptionReturnTo,
  rememberSubscriptionReturnTo,
} from "@/lib/subscriptionCta";

import { LEGACY_MONTHLY_PRICE_RUB, formatRub } from "@/lib/subscriptionPrices";
import { STORE_STATUS_LABEL, STORE_SUBSCRIPTIONS, paymentConditions, retryOffer, storeSubscriptionSource, trialReturnOutcome, withRetryPrice } from "@/lib/subscribeFlow.js";
import { useGiftSales } from "@/lib/gifts";
import subscriptionExpiredPng from "@/assets/subscription/subscription-expired.png";

type SubscriptionStatusResponse = {
  ok?: boolean;
  plan?: string | null;
  status?: string | null;
  status_label?: string | null;
  started_at?: string | null;
  expires_at?: string | null;
  payment_method?: string | null;
  can_cancel?: boolean;
  canceled_at?: string | null;
  next_charge_at?: string | null;
  source?: string | null;
  is_trial?: boolean;
  promo_requires_subscribing?: boolean | null;
  auto_renewal_enabled?: boolean;
  price_rub?: number | null;
  gift_term_months?: number | null;
  payment_retry_scheduled?: boolean;
  retry_pay_price_rub?: number | null;
  card_update_required?: boolean;
  entitlement?: { active?: boolean; subscription_source?: string | null; expires_at?: string | null } | null;
  error?: string | null;
};

type UiPlan = "month" | "year";

type ApiPlan = "monthly" | "annual";
type SubscriptionLocationState = { from?: string } | null;
type CancellationReason =
  | "too_expensive"
  | "rarely_use"
  | "missing_restaurants"
  | "missing_features"
  | "other_app"
  | "technical_issues"
  | "taking_break"
  | "other";

const PLAN_LABELS: Record<string, string> = {
  monthly: "Месячная",
  annual: "Годовая",
  mock: "Бесплатный период",
};

const PLAN_PRICE_BADGES: Record<string, string> = {
  annual: "1 490 РУБ / ГОД",
  mock: "ПРОБНЫЙ ПЕРИОД",
};

const INTRO_TRIAL_PROMO_CODE = "RS7FREE";
const PENDING_TRIAL_PAYMENT_KEY = "rs_pending_intro_trial_payment_id";
const RESUME_AFTER_CARD_BIND_KEY = "rs_resume_after_card_bind";

const CANCELLATION_REASONS: Array<{ value: CancellationReason; label: string }> = [
  { value: "too_expensive", label: "Слишком дорого" },
  { value: "rarely_use", label: "Пользуюсь редко" },
  { value: "missing_restaurants", label: "Не нашел нужные рестораны" },
  { value: "missing_features", label: "Не хватает нужных функций" },
  { value: "other_app", label: "Есть другое приложение" },
  { value: "technical_issues", label: "Были технические проблемы" },
  { value: "taking_break", label: "Хочу сделать перерыв" },
  { value: "other", label: "Другое" },
];

function CancellationReasonIcon({ reason }: { reason: CancellationReason }) {
  if (reason === "too_expensive") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 7.2h4.8a2.4 2.4 0 0 1 0 4.8H9V5.8M9 12v6.2M9 14.8h6.2M7.2 12H15" />
      </svg>
    );
  }

  if (reason === "rarely_use") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.2V12l3.4 2.1" />
        <path d="M7.5 4.8 5.2 2.8M16.5 4.8l2.3-2" />
      </svg>
    );
  }

  if (reason === "missing_restaurants") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21s6.5-5.8 6.5-11.2A6.5 6.5 0 0 0 5.5 9.8C5.5 15.2 12 21 12 21Z" />
      </svg>
    );
  }

  if (reason === "missing_features") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4.5v15M4.5 12h15" />
        <path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6" />
      </svg>
    );
  }

  if (reason === "other_app") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="7" y="2.8" width="10" height="18.4" rx="2.6" />
        <path d="M10.2 17.8h3.6M10 6h4" />
      </svg>
    );
  }

  if (reason === "technical_issues") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5.5" y="7" width="13" height="11" rx="3" />
        <path d="M8 4.5 10 7M16 4.5 14 7M9 11h.1M15 11h.1M9 15h6M3.5 11h2M18.5 11h2M3.5 15h2M18.5 15h2" />
      </svg>
    );
  }

  if (reason === "taking_break") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M9.2 8.5v7M14.8 8.5v7" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 19.2h4.2L19 9.4a2.8 2.8 0 0 0-4-4L5.2 15.2 5 19.2Z" />
      <path d="m13.2 7.2 3.6 3.6M4.5 20h15" />
    </svg>
  );
}

const ERROR_LABELS: Record<string, string> = {
  invalid_code: "Промокод не найден",
  not_found: "Промокод не найден",
  expired_code: "Срок действия промокода истёк",
  expired: "Срок действия промокода истёк",
  already_used: "Вы уже использовали этот промокод",
  not_started: "Акция еще не началась",
  global_limit_reached: "Лимит использований исчерпан",
  user_limit_reached: "Вы уже использовали этот промокод",
  intro_trial_unavailable: "Пробный период доступен только пользователям без прошлых подписок",
  trial_requires_card_binding: "Для пробного периода нужно привязать карту",
  invalid_plan_for_promo: "Этот промокод недоступен для выбранного тарифа",
  network_error: "Ошибка сети. Попробуйте позже.",
};

function mapUiPlanToApi(plan: UiPlan): ApiPlan {
  if (plan === "month") return "monthly";
  return "annual";
}

function rememberPendingTrialPayment(paymentId?: string) {
  if (typeof window === "undefined" || !paymentId) return;
  try {
    window.sessionStorage.setItem(PENDING_TRIAL_PAYMENT_KEY, paymentId);
  } catch { /* ignore */ }
}

function forgetPendingTrialPayment() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_TRIAL_PAYMENT_KEY);
  } catch { /* ignore */ }
}

function rememberResumeAfterCardBind() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(RESUME_AFTER_CARD_BIND_KEY, "1");
  } catch { /* ignore */ }
}

function forgetResumeAfterCardBind() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RESUME_AFTER_CARD_BIND_KEY);
  } catch { /* ignore */ }
}

function SubscriptionSkeleton() {
  return (
    <div className="account-subscription__grid" aria-hidden="true">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="account-subscription__tile account-skeleton">
          <div className="account-skeleton__line" />
          <div className="account-skeleton__line account-skeleton__line--wide" />
          <div className="account-skeleton__line account-skeleton__line--short" />
        </div>
      ))}
    </div>
  );
}

export default function AccountSubscription() {
  const giftSales = useGiftSales();
  const location = useLocation() as { state: SubscriptionLocationState };
  const navigate = useNavigate();
  const { accessToken, logout } = useAuth((state) => ({
    accessToken: state.accessToken || undefined,
    logout: state.logout,
  }));
  const hasActiveSub = useSubscriptionStore(selectHasActiveSub);
  const setHasActiveSub = useSubscriptionStore(selectSetHasActiveSub);
  const setHasSubscriptionHistory = useSubscriptionStore(selectSetHasSubscriptionHistory);
  const [statusData, setStatusData] = useState<SubscriptionStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<unknown>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentPlan, setPaymentPlan] = useState<UiPlan | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<UiPlan | null>('year');
  const [promoError, setPromoError] = useState<string | null>(null);


  const [promoLoading, setPromoLoading] = useState(false);
  const [renewPlansOpen, setRenewPlansOpen] = useState(false);
  const [annualOfferOpen, setAnnualOfferOpen] = useState(false);
  const [promoQuote, setPromoQuote] = useState<PromoQuote | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [isCancelReasonOpen, setIsCancelReasonOpen] = useState(false);
  // Отмена: сначала напоминаем, что есть в приложении, потом причина и подтверждение с датой конца доступа.
  const [cancelStep, setCancelStep] = useState<"app" | "reason" | "confirm">("app");
  const [cancelReason, setCancelReason] = useState<CancellationReason | null>(null);
  const [cancelReasonDetails, setCancelReasonDetails] = useState("");
  const resumingRef = useRef(false);
  const pollTrialActivationRef = useRef<((options?: { maxAttempts?: number; showPending?: boolean }) => Promise<boolean>) | null>(null);
  const pendingPollStartedRef = useRef<string | null>(null);
  const startIntroTrialRef = useRef<((plan: UiPlan) => void) | null>(null);
  const latestStatusRef = useRef<SubscriptionStatusResponse | null>(null);

  const fetchStatus = useCallback(async () => {
    if (!accessToken) {
      setStatusData(null);
      setLoading(false);
      if (hasActiveSub) {
        setHasActiveSub(false);
      }
      setHasSubscriptionHistory(false);
      return false;
    }
    setLoading(true);
    setError(null);
    setServiceError(null);
    try {
      const response = await apiGet<SubscriptionStatusResponse>(
        "/api/subscriptions/status",
        accessToken,
      );

      if (response && typeof response === "object" && response.ok === false) {
        setStatusData(null);
        setError(
          typeof response.error === "string" && response.error.trim()
            ? response.error
            : "Не удалось загрузить статус подписки. Попробуйте позже.",
        );
        return false;
      }

      const normalizeStatus = (value?: string | null, expiresAt?: string | null) => {
        if (typeof value !== "string") return "none" as const;
        const trimmed = value.trim().toLowerCase();

        if ((trimmed === "active" || trimmed === "canceled") && expiresAt) {
          const expiresDate = new Date(expiresAt);
          if (!isNaN(expiresDate.getTime()) && expiresDate < new Date()) {
            return "expired";
          }
          return "active";
        }

        const known = ["active", "expired", "canceled", "none"] as const;
        if (known.includes(trimmed as (typeof known)[number])) {
          return trimmed as (typeof known)[number];
        }
        return (trimmed || "none") as (typeof known)[number] | string;
      };

      const normalized = {
        ...response,
        status: normalizeStatus(response?.status, response?.expires_at),
        plan: typeof response?.plan === "string" ? response.plan.trim() : response?.plan ?? null,
        payment_method:
          typeof response?.payment_method === "string" && response.payment_method.trim()
            ? response.payment_method.trim()
            : response?.payment_method ?? null,
      } satisfies SubscriptionStatusResponse;

      latestStatusRef.current = normalized;
      setStatusData(normalized);
      setHasActiveSub(normalized.status === "active");
      setHasSubscriptionHistory(Boolean(normalized.status && normalized.status !== "none"));
      return normalized.status === "active";
    } catch (err) {
      if (isUnauthorizedError(err)) {
        logout();
        setStatusData(null);
        setError(null);
        setHasActiveSub(false);
        setHasSubscriptionHistory(false);
        return false;
      }
      if (err instanceof ApiError && err.status === 404) {
        setStatusData({ status: "none", status_label: null, expires_at: null });
        setError(null);
        setHasActiveSub(false);
        setHasSubscriptionHistory(false);
        return false;
      }
      console.error("Failed to load subscription status", err);
      if (isServiceUnavailableError(err)) setServiceError(err);
      setError("Не удалось загрузить статус подписки. Попробуйте позже.");
      setHasActiveSub(false);
      setHasSubscriptionHistory(false);
      return false;
    } finally {
      setLoading(false);
    }
  }, [accessToken, hasActiveSub, logout, setHasActiveSub, setHasSubscriptionHistory]);

  const showSuccessAndReturn = useCallback(() => {
    const returnTo = readSubscriptionReturnTo();
    if (returnTo) forgetSubscriptionReturnTo();

    // Последний шаг метрики окна «Вход и подписка»: оплата прошла (пробный с картой тоже считается).
    analytics.track("subscribe_payment_succeeded", { source_page: "subscription_management" });
    analytics.reachGoal("subscribe_payment_succeeded");

    const latest = latestStatusRef.current;

    // На телефоне после любой оплаты предлагаем приложение, на компьютере окно только для пробного периода.
    if ((latest?.is_trial && latest?.auto_renewal_enabled) || visitorDevice() !== "desktop") {
      // Пробный с картой: окно «Пробный период начался» с переходом в приложение.
      openTrialStarted({ returnTo });
    } else {
      showSubscriptionSuccess({
        onContinue: () => {
          if (returnTo) navigate(returnTo, { replace: true });
        },
      });
    }

    if (returnTo) navigate(returnTo, { replace: true });
  }, [navigate]);

  const pollTrialActivation = useCallback(
    async ({ maxAttempts = 12, showPending = false }: { maxAttempts?: number; showPending?: boolean } = {}) => {
      if (!accessToken || typeof window === "undefined") return false;

      const pendingPaymentId = window.sessionStorage.getItem(PENDING_TRIAL_PAYMENT_KEY) || "";
      if (!pendingPaymentId) return false;

      // Ошибку в конце показываем, если оплата прошла или проверить её не вышло ни разу
      let paymentPassed = false;
      let checked = false;
      let pendingShown = false;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const syncRes = await syncTrialPayment(accessToken, {
            payment_id: pendingPaymentId,
          });
          const isActive = await fetchStatus();

          const outcome = trialReturnOutcome({ ...syncRes, active: syncRes?.active || isActive });
          checked = true;

          if (outcome === "active") {
            forgetPendingTrialPayment();
            showSuccessAndReturn();
            return true;
          }

          if (outcome === "declined" || outcome === "abandoned") {
            forgetPendingTrialPayment();
            if (outcome === "declined") {
              showTrialDeclined(() => {
                const plan = window.sessionStorage.getItem("rs_checkout_plan");
                startIntroTrialRef.current?.(plan === "month" ? "month" : "year");
              });
            }
            return false;
          }

          if (outcome === "processing") paymentPassed = true;

          if (showPending && paymentPassed && !pendingShown) {
            pendingShown = true;
            showSubscriptionPending(() => {
              void pollTrialActivationRef.current?.({ maxAttempts: 1 });
            });
          }
        } catch (err) {
          if (isUnauthorizedError(err)) {
            logout();
            return false;
          }
          console.error("Failed to sync trial payment", err);
        }

        if (attempt < maxAttempts - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
        }
      }

      if (checked && !paymentPassed) return false;

      showSubscriptionError(
        () => {
          void pollTrialActivationRef.current?.({ maxAttempts: 1 });
        },
        () => {
          void pollTrialActivationRef.current?.({ maxAttempts: 12, showPending: true });
        },
      );
      return false;
    },
    [accessToken, fetchStatus, logout, showSuccessAndReturn],
  );
  pollTrialActivationRef.current = pollTrialActivation;

  useEffect(() => {
    fetchStatus();
    const stateFrom = location.state && typeof location.state.from === "string" ? location.state.from : null;
    if (stateFrom) rememberSubscriptionReturnTo(stateFrom);
    const prevPath = typeof window !== "undefined" ? window.sessionStorage.getItem("rs_prev_path") : null;
    const sourcePage = stateFrom || prevPath || document.referrer || "direct";
    analytics.track("subscription_page_view", {
      source_context: sourcePage,
      source_page: sourcePage,
      current_status: statusData?.status || "none"
    });
  }, []); // Only once on mount

  useEffect(() => {
    if (!accessToken || typeof window === "undefined") return;

    const pendingPaymentId = window.sessionStorage.getItem(PENDING_TRIAL_PAYMENT_KEY) || "";
    if (!pendingPaymentId) return;
    if (pendingPollStartedRef.current === pendingPaymentId) return;
    pendingPollStartedRef.current = pendingPaymentId;

    void pollTrialActivation({ maxAttempts: 12, showPending: true });
  }, [accessToken, pollTrialActivation]);

  const formatDate = useCallback((value?: string | null) => {
    if (!value) return null;
    try {
      return new Date(value).toLocaleDateString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch (err) {
      console.error("Failed to format subscription expires_at", err);
      return value;
    }
  }, []);

  const status = statusData?.status || "none";
  const isActive = status === "active";
  const isCanceled = status === "canceled";
  const isExpired = status === "expired";
  const isCancellationScheduled = Boolean(statusData?.canceled_at);
  const isPaymentRetryScheduled = Boolean(
    isExpired && statusData?.payment_retry_scheduled && statusData?.can_cancel,
  );
  // Карта не годится: повтора с неё не будет, next_charge_at — до какого дня ждём новую.
  // Без поля (старый сервер) остаётся обычный экран повтора.
  const isCardUpdateRequired = isPaymentRetryScheduled && Boolean(statusData?.card_update_required);
  // Идут повторы: можно не ждать и оплатить сейчас по своей цене. Без поля (старый сервер) остаётся «Возобновить подписку».
  const retryPrice = isPaymentRetryScheduled && !isCardUpdateRequired ? retryOffer(statusData) : null;
  const retryPay = retryPrice
    ? paymentConditions({ plan: retryPrice.plan, trial: false, prices: withRetryPrice({}, retryPrice) })
    : null;
  const expiresLabel = useMemo(() => formatDate(statusData?.expires_at), [statusData?.expires_at, formatDate]);
  const currentPlanKey = typeof statusData?.plan === "string" ? statusData.plan.trim().toLowerCase() : "";
  const currentUiPlan: UiPlan | null = currentPlanKey === "monthly" ? "month" : currentPlanKey === "annual" ? "year" : null;
  const planTitle = statusData?.gift_term_months ? `Подарочная подписка на ${statusData.gift_term_months === 12 ? '1 год' : '6 месяцев'}` : PLAN_LABELS[currentPlanKey] || "Тариф";
  // Действующий месячный тариф стоит столько, на сколько оформлен (price_rub из /status),
  // а не столько, сколько платят новые. Ответ без поля описывает старые подписки: 199 ₽.
  const statusPrice = Number(statusData?.price_rub);
  const currentMonthlyPriceRub = Number.isFinite(statusPrice) && statusPrice > 0 ? statusPrice : LEGACY_MONTHLY_PRICE_RUB;
  const planPriceBadge = statusData?.gift_term_months ? 'ПОДАРОЧНЫЙ ДОСТУП' : currentPlanKey === "monthly"
    ? `${currentMonthlyPriceRub} РУБ / МЕСЯЦ`
    : PLAN_PRICE_BADGES[currentPlanKey] || "ТЕКУЩИЙ ТАРИФ";
  const expiredTitle = isPaymentRetryScheduled ? "Оплата не прошла" : "Подписка истекла";
  const expiredDescription = isPaymentRetryScheduled
    ? statusData?.next_charge_at
      ? `Мы повторим списание ${formatDate(statusData.next_charge_at) ?? "в ближайшее время"}. Вы можете отменить повторное списание ниже.`
      : "Мы попробуем списать оплату ещё раз. Вы можете отменить повторное списание ниже."
    : `Ваша подписка на ${planTitle} закончилась ${expiresLabel ?? ""}`.trim();
  const isAnnualPlan = currentPlanKey === "annual";
  const canShowAnnualOffer = isActive && currentPlanKey === "monthly" && !statusData?.gift_term_months;
  // Подарок: ни тарифа с ценой, ни списаний, ни промодоступа.
  const isGift = Boolean(statusData?.gift_term_months);
  const isNonRenewingPromoAccess =
    !isGift && statusData?.source?.startsWith("promo:") && statusData?.promo_requires_subscribing === false;
  const isAutoRenewalEnabled = Boolean(statusData?.auto_renewal_enabled);
  // Пробный с картой: до первого списания кнопка называется «Отменить автосписание».
  const isTrialAutopay = Boolean(statusData?.is_trial && isAutoRenewalEnabled && statusData?.next_charge_at);
  const activePlanTitle = isGift ? (statusData?.gift_term_months === 12 ? "Подарок на год" : "Подарок на 6 месяцев") : isNonRenewingPromoAccess ? "Промодоступ" : currentPlanKey === "annual" ? "Год" : currentPlanKey === "monthly" ? "Месяц" : currentPlanKey === "mock" ? "Промодоступ" : planTitle;
  const activePlanPrice = isGift ? "" : isNonRenewingPromoAccess ? "0 ₽" : currentPlanKey === "annual" ? "1 490 ₽" : currentPlanKey === "monthly" ? formatRub(currentMonthlyPriceRub) : currentPlanKey === "mock" ? "0 ₽" : planPriceBadge;
  const activePlanPeriod = isGift || isNonRenewingPromoAccess ? "" : currentPlanKey === "annual" ? "/год" : currentPlanKey === "monthly" ? "/мес" : "";
  const activeRenewalLabel = isCancellationScheduled
    ? "Автопродление отключено"
    : isAutoRenewalEnabled
      ? "Автопродление включено"
      : "Автопродление не подключено";
  // Главная дата карточки: подпись, сама дата крупно и строки справа (автопродление, для пробного ещё сумма первого списания).
  const nextChargeLabel = formatDate(statusData?.next_charge_at);
  const activeDate = isCancellationScheduled
    ? { label: "Доступ до", value: expiresLabel ?? "—", meta: [activeRenewalLabel] }
    : !isAutoRenewalEnabled
      ? {
          label: statusData?.is_trial || isNonRenewingPromoAccess ? "Доступ по промокоду до" : "Подписка действует до",
          value: expiresLabel ?? "—",
          meta: [activeRenewalLabel],
        }
      : statusData?.next_charge_at
        ? statusData?.is_trial
          ? {
              label: "Первое списание",
              value: nextChargeLabel ?? "—",
              meta: statusPrice > 0 ? [`Спишем ${formatRub(statusPrice)}`, activeRenewalLabel] : [activeRenewalLabel],
            }
          : { label: "Следующее списание", value: nextChargeLabel ?? "—", meta: [activeRenewalLabel] }
        : statusData?.is_trial
          ? { label: "Окончание пробного периода", value: expiresLabel ?? "—", meta: [activeRenewalLabel] }
          : { label: "Следующее списание", value: expiresLabel ?? "—", meta: [activeRenewalLabel] };

  const showHistory = (isActive || isCanceled || isExpired) && !loading;
  const isNeverSubscribed = status === "none" && !showHistory;
  const showAnnualOffer = annualOfferOpen && canShowAnnualOffer && !isNonRenewingPromoAccess;
  const showRenewCheckout = (isExpired || isCanceled) && renewPlansOpen;

  const pageTitle = showAnnualOffer
    ? "Сэкономьте с годовым тарифом"
    : showRenewCheckout
      ? "Возобновить подписку"
      : isPaymentRetryScheduled
        ? "Управление подпиской"
        : isNeverSubscribed
          ? "Выберите тариф"
          : isActive
            ? "Моя подписка"
            : "Управление подпиской";

  const promoErrorLabel = useMemo(() => {
    if (!promoError) return null;
    return ERROR_LABELS[promoError] ?? promoError ?? "Не удалось применить промокод";
  }, [promoError]);

  const createPayment = useCallback(
    async (plan: UiPlan, code?: string, deferUntilPeriodEnd?: boolean) => {
      if (!accessToken || paymentPlan) return;

      setPaymentError(null);
      setPaymentPlan(plan);
      const apiPlan = mapUiPlanToApi(plan);

      analytics.track("checkout_started", {
        plan,
        payment_flow: "initial",
        source_page: "subscription_management",
      });
      // Force Metrika to load now (it's normally lazy) so the goal is sent
      // before we redirect away from this page.
      analytics.reachGoal('checkout_started');

      try {
        const body: any = { plan: apiPlan, autopay_consent: true, attribution: paymentAttribution() };
        if (code) body.promo_code = code;
        if (deferUntilPeriodEnd) body.defer_until_period_end = true;

        const res = await apiPost<{ confirmation_url?: string; payment_id?: string; error?: string }>(
          "/api/payments/create",
          body,
          accessToken,
        );

        const confirmationUrl =
          typeof res?.confirmation_url === "string" && res.confirmation_url.trim()
            ? res.confirmation_url.trim()
            : null;

        if (confirmationUrl) {
          // Persist plan so PaySuccess / PaymentResult can read it after redirect.
          try {
            sessionStorage.setItem("rs_checkout_plan", plan);
            if (res.payment_id) sessionStorage.setItem("rs_checkout_payment_id", res.payment_id);
          } catch { /* ignore */ }
          analytics.track("payment_redirect_opened", {
            payment_id: res.payment_id || null,
            plan,
            payment_flow: "initial",
            source_page: "subscription_management",
          });
          // Wait 400ms so Metrika has time to send the checkout_started beacon
          // before the browser navigates away to YooKassa.
          await new Promise((r) => setTimeout(r, 400));
          window.location.href = confirmationUrl;
          return;
        }

        const message =
          typeof res?.error === "string" && res.error.trim()
            ? res.error.trim()
            : "Не удалось создать платёж. Попробуйте позже.";
        analytics.track("payment_creation_failed", {
          plan,
          payment_flow: "initial",
          source_page: "subscription_management",
          reason: "missing_confirmation_url",
        });
        setPaymentError(message);
      } catch (err) {
        if (isUnauthorizedError(err)) {
          logout();
          setPaymentError(null);
          setPaymentPlan(null);
          return;
        }
        console.error("Failed to create payment", err);
        analytics.track("payment_creation_failed", {
          plan,
          payment_flow: "initial",
          source_page: "subscription_management",
          reason: "request_error",
        });
        setPaymentError("Не удалось создать платёж. Попробуйте позже.");
      } finally {
        setPaymentPlan(null);
      }
    },
    [accessToken, logout, paymentPlan],
  );

  const startIntroTrial = useCallback(
    async (plan: UiPlan) => {
      if (!accessToken || paymentPlan) return;

      setPaymentError(null);
      setPaymentPlan(plan);
      const apiPlan = mapUiPlanToApi(plan);

      analytics.track("payment_method_attach_started", {
        plan,
        source_page: "subscription_management",
        method: "intro_trial_attach",
      });
      analytics.reachGoal('payment_method_attach_started');

      try {
        const attachRes = await attachPaymentMethod(accessToken, {
          promo_code: INTRO_TRIAL_PROMO_CODE,
          plan: apiPlan,
          return_url: window.location.origin + "/account/subscription",
        });

        const confirmationUrl =
          typeof attachRes?.confirmation_url === "string" && attachRes.confirmation_url.trim()
            ? attachRes.confirmation_url.trim()
            : null;

        if (confirmationUrl) {
          try {
            sessionStorage.setItem("rs_checkout_plan", plan);
            if (attachRes.payment_id) sessionStorage.setItem("rs_checkout_payment_id", attachRes.payment_id);
          } catch { /* ignore */ }
          rememberPendingTrialPayment(attachRes.payment_id);
          analytics.track("payment_method_attach_redirect_opened", {
            payment_id: attachRes.payment_id || null,
            plan,
            payment_flow: "intro_trial",
            source_page: "subscription_management",
          });
          await new Promise((r) => setTimeout(r, 400));
          window.location.href = confirmationUrl;
          return;
        }

        analytics.track("payment_method_attach_failed", {
          plan,
          payment_flow: "intro_trial",
          source_page: "subscription_management",
          reason: "missing_confirmation_url",
        });
        setPaymentError("Не удалось начать пробный период. Попробуйте позже.");
      } catch (err) {
        if (isUnauthorizedError(err)) {
          logout();
          setPaymentError(null);
          setPaymentPlan(null);
          return;
        }

        if (err instanceof ApiError && err.payload && typeof err.payload === "object") {
          const payload = err.payload as { error?: string };
          const code = typeof payload.error === "string" ? payload.error : null;
          setPaymentError(code ? ERROR_LABELS[code] ?? code : "Не удалось начать пробный период. Попробуйте позже.");
        } else {
          console.error("Failed to attach payment method for trial", err);
          analytics.track("payment_method_attach_failed", {
            plan,
            payment_flow: "intro_trial",
            source_page: "subscription_management",
            reason: "request_error",
          });
          setPaymentError("Не удалось начать пробный период. Попробуйте позже.");
        }
      } finally {
        setPaymentPlan(null);
      }
    },
    [accessToken, logout, paymentPlan],
  );

  startIntroTrialRef.current = startIntroTrial;

  const handleSelectPlan = useCallback((plan: UiPlan) => {
    setSelectedPlan(plan);
    analytics.track("plan_selected", { plan });
  }, []);

  const handleQuotePromo = useCallback(async (code: string) => {
    const trimmedCode = code.trim();
    if (!accessToken || !trimmedCode || promoLoading) return;

    setPromoLoading(true);
    setPromoError(null);
    setPromoQuote(null);

    try {
      const res = await quotePromo(trimmedCode, accessToken);
      if (res?.valid) {
        setPromoQuote(res);
      } else {
        setPromoError(res?.error || "invalid_code");
      }
    } catch (err) {
      console.error("promo quote error", err);
      if (err instanceof ApiError && err.payload && typeof err.payload === 'object') {
        const payload = err.payload as any;
        setPromoError(payload.error || "network_error");
      } else {
        setPromoError("network_error");
      }
    } finally {
      setPromoLoading(false);
    }
  }, [accessToken, promoLoading]);

  const handleRedeemPromo = useCallback(async (code: string) => {
    const trimmedCode = code.trim();
    if (!accessToken || !trimmedCode || promoLoading) return;

    setPromoLoading(true);
    setPromoError(null);

    try {
      const res = await redeemPromo(trimmedCode, accessToken, selectedPlan ? mapUiPlanToApi(selectedPlan) : undefined);
      if (res?.success) {
        analytics.track("promo_redeemed", { code: trimmedCode });
        if (res.next_step === 'link_card') {
          // Zero-Auth attach
          let planToUse: UiPlan | null = selectedPlan;
          if (promoQuote?.plan === 'annual') planToUse = 'year';
          if (promoQuote?.plan === 'monthly') planToUse = 'month';
          if (!planToUse) planToUse = 'month';

          analytics.track("payment_method_attach_started", {
            plan: planToUse,
            source_page: "subscription_management",
            method: "promo_attach",
          });
          const attachRes = await attachPaymentMethod(accessToken, {
            promo_code: trimmedCode,
            plan: mapUiPlanToApi(planToUse),
            return_url: window.location.origin + '/account/subscription'
          });

          if (attachRes?.confirmation_url) {
            try {
              sessionStorage.setItem("rs_checkout_plan", planToUse);
              if (attachRes.payment_id) sessionStorage.setItem("rs_checkout_payment_id", attachRes.payment_id);
            } catch { /* ignore */ }
            rememberPendingTrialPayment(attachRes.payment_id);
            analytics.track("payment_method_attach_redirect_opened", {
              payment_id: attachRes.payment_id || null,
              plan: planToUse,
              payment_flow: "promo_attach",
              source_page: "subscription_management",
            });
            window.location.href = attachRes.confirmation_url;
            return;
          }
          analytics.track("payment_method_attach_failed", {
            plan: planToUse,
            payment_flow: "promo_attach",
            source_page: "subscription_management",
            reason: "missing_confirmation_url",
          });
        } else if (res.next_step === 'payment') {
          // Use selected plan or default
          let planToUse: UiPlan | null = selectedPlan;

          // If promo forces a plan, use it
          if (promoQuote?.plan === 'annual') planToUse = 'year';
          if (promoQuote?.plan === 'monthly') planToUse = 'month';

          // Default fallback
          if (!planToUse) planToUse = 'month';

          createPayment(planToUse, trimmedCode);
        } else {
          setPromoQuote(null);
          setRenewPlansOpen(false);
          await fetchStatus();
        }
      } else {
        setPromoError(res?.error || "unknown_error");
      }
    } catch (err) {
      console.error("promo redeem error", err);
      if (err instanceof ApiError && err.payload && typeof err.payload === 'object') {
        const payload = err.payload as any;
        setPromoError(payload.error || "network_error");
      } else {
        setPromoError("network_error");
      }
    } finally {
      setPromoLoading(false);
    }
  }, [accessToken, promoLoading, promoQuote, createPayment, fetchStatus, selectedPlan]);

  const handleProceed = useCallback(() => {
    const isFreeAccessNoCard = promoQuote?.type === 'free_days' && !promoQuote.requires_subscribing;

    if (selectedPlan || isFreeAccessNoCard) {
      if (promoQuote?.type === 'free_days') {
        // Use either the code from quote (preferred) or what we might have elsewhere
        handleRedeemPromo(promoQuote.code || '');
      } else if (selectedPlan) {
        if (isNeverSubscribed && !promoQuote) {
          startIntroTrial(selectedPlan);
        } else {
          createPayment(selectedPlan, promoQuote?.code);
        }
      }
    }
  }, [selectedPlan, createPayment, promoQuote, handleRedeemPromo, isNeverSubscribed, startIntroTrial]);

  const handleResetPromo = useCallback(() => {
    setPromoQuote(null);
    setPromoError(null);
  }, []);

  const handleOpenAnnualOffer = useCallback(() => {
    setAnnualOfferOpen(true);
    analytics.track("annual_upgrade_offer_opened", { source_page: "subscription_management" });
  }, []);

  const handleOpenRenewCheckout = useCallback(() => {
    setRenewPlansOpen(true);
    setPaymentError(null);
    if (!selectedPlan) {
      setSelectedPlan("year");
    }
    analytics.track("renew_checkout_opened", {
      plan: statusData?.plan || "unknown",
      source_page: "subscription_management",
    });
  }, [selectedPlan, statusData?.plan]);

  const handleAnnualUpgrade = useCallback(() => {
    createPayment("year", undefined, Boolean(isActive && currentUiPlan === "month"));
  }, [createPayment, currentUiPlan, isActive]);

  useEffect(() => {
    if (!canShowAnnualOffer && annualOfferOpen) {
      setAnnualOfferOpen(false);
    }
  }, [annualOfferOpen, canShowAnnualOffer]);

  useEffect(() => {
    if (!isExpired && !isCanceled && renewPlansOpen) {
      setRenewPlansOpen(false);
    }
  }, [isCanceled, isExpired, renewPlansOpen]);

  const handleOpenCancelReason = useCallback(() => {
    if (!accessToken || canceling) return;
    setCancelReason(null);
    setCancelReasonDetails("");
    setCancelStep("app");
    setIsCancelReasonOpen(true);
    analytics.track("subscription_cancel_reason_opened", {
      plan: statusData?.plan || "unknown",
      source_page: "subscription_management",
    });
  }, [accessToken, canceling, statusData?.plan]);

  // Ссылка «Отменить автосписание» из уведомления после оплаты открывает окно отмены.
  useEffect(() => {
    if (!new URLSearchParams(location.search).get("cancel")) return;
    if (!statusData?.can_cancel) return;
    navigate("/account/subscription", { replace: true });
    handleOpenCancelReason();
  }, [location.search, statusData?.can_cancel, handleOpenCancelReason, navigate]);

  const handleCloseCancelReason = useCallback(() => {
    if (canceling) return;
    setIsCancelReasonOpen(false);
  }, [canceling]);

  useEffect(() => {
    if (!isCancelReasonOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseCancelReason();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleCloseCancelReason, isCancelReasonOpen]);

  const handleCancel = useCallback(async () => {
    if (!accessToken || canceling || !cancelReason) return;

    const selectedReason = cancelReason;
    const selectedReasonDetails = selectedReason === "other" ? cancelReasonDetails.trim().slice(0, 500) : "";

    setCanceling(true);
    try {
      const res = await apiPost<{ ok: boolean; error?: string }>(
        "/api/subscriptions/cancel",
        {
          reason: selectedReason,
          details: selectedReasonDetails || undefined,
          source_page: "subscription_management",
        },
        accessToken,
      );
      if (res?.ok) {
        analytics.track("subscription_canceled", {
          plan: statusData?.plan || "unknown",
          cancel_reason: selectedReason,
          cancel_reason_details: selectedReasonDetails || undefined,
        });
        setIsCancelReasonOpen(false);
        await fetchStatus();
      } else {
        alert(res?.error || "Не удалось отменить подписку");
      }
    } catch (err) {
      console.error("Cancel sub error", err);
      alert("Ошибка при отмене подписки");
    } finally {
      setCanceling(false);
    }
  }, [accessToken, cancelReason, cancelReasonDetails, canceling, fetchStatus, statusData?.plan]);

  const resumeAutopay = useCallback(async ({
    attachIfMissing,
    silentMissingCard = false,
  }: {
    attachIfMissing: boolean;
    silentMissingCard?: boolean;
  }) => {
    if (!accessToken || resumingRef.current) return "busy" as const;

    resumingRef.current = true;
    setResuming(true);
    setPaymentError(null);
    try {
      await apiGet(`/api/payment-methods?t=${Date.now()}`, accessToken).catch(() => null);

      const res = await apiPost<{ ok: boolean; error?: string }>("/api/subscriptions/resume", {}, accessToken);
      if (res?.ok) {
        forgetResumeAfterCardBind();
        analytics.track("subscription_resumed", { plan: statusData?.plan || "unknown" });
        await fetchStatus();
        return "resumed" as const;
      }

      if (res?.error === "no_payment_method" && attachIfMissing) {
        rememberResumeAfterCardBind();
        analytics.track("payment_method_attach_started", {
          source_page: "subscription_management",
          reason: "resume_subscription",
        });

        const attachRes = await attachPaymentMethod(accessToken, {
          return_url: `${window.location.origin}/account/subscription?resume_autopay=1`,
        });

        const confirmationUrl =
          typeof attachRes?.confirmation_url === "string" && attachRes.confirmation_url.trim()
            ? attachRes.confirmation_url.trim()
            : null;

        if (confirmationUrl) {
          window.location.href = confirmationUrl;
          return "attaching" as const;
        }

        forgetResumeAfterCardBind();
        setPaymentError("Не удалось открыть привязку карты. Попробуйте позже.");
        return "error" as const;
      }

      if (res?.error === "no_payment_method" && silentMissingCard) {
        return "missing_card" as const;
      }

      const message =
        res?.error === "no_payment_method"
          ? "Карта ещё не привязалась. Попробуйте ещё раз через несколько секунд."
          : res?.error || "Не удалось возобновить подписку";
      setPaymentError(message);
      return "error" as const;
    } catch (err) {
      if (isUnauthorizedError(err)) {
        logout();
        setPaymentError(null);
        return "unauthorized" as const;
      }
      console.error("Resume sub error", err);
      setPaymentError("Ошибка при возобновлении подписки");
      return "error" as const;
    } finally {
      resumingRef.current = false;
      setResuming(false);
    }
  }, [accessToken, fetchStatus, logout, statusData?.plan]);

  const handleResume = useCallback(() => {
    resumeAutopay({ attachIfMissing: true });
  }, [resumeAutopay]);

  useEffect(() => {
    if (!accessToken || typeof window === "undefined") return;

    const shouldResume =
      new URLSearchParams(window.location.search).get("resume_autopay") === "1" ||
      window.sessionStorage.getItem(RESUME_AFTER_CARD_BIND_KEY) === "1";

    if (!shouldResume) return;

    let canceled = false;

    const pollResume = async () => {
      for (let attempt = 0; attempt < 10 && !canceled; attempt += 1) {
        const result = await resumeAutopay({ attachIfMissing: false, silentMissingCard: true });
        await fetchStatus();

        const fresh = await apiGet<SubscriptionStatusResponse>(
          `/api/subscriptions/status?t=${Date.now()}`,
          accessToken,
        ).catch(() => null);

        if (fresh?.status === "active" && !fresh?.canceled_at) {
          forgetResumeAfterCardBind();
          if (window.location.search.includes("resume_autopay=1")) {
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);
          }
          return;
        }

        if (result === "resumed") return;

        await new Promise((resolve) => window.setTimeout(resolve, 1800));
      }

      if (!canceled) {
        forgetResumeAfterCardBind();
        setPaymentError("Карта ещё не привязалась. Попробуйте возобновить подписку через несколько секунд.");
      }
    };

    pollResume();

    return () => {
      canceled = true;
    };
  }, [accessToken, fetchStatus, resumeAutopay]);

  const renderActiveSubscriptionAction = useCallback(() => {
    if (!isCancellationScheduled && !statusData?.can_cancel) return null;
    const canOfferAnnual = !isCancellationScheduled && !isAnnualPlan && !isNonRenewingPromoAccess;

    return (
      <div className="rs-sub__actions">
        {!isCancellationScheduled && (
          <Link className="rs-sub-btn rs-sub-btn--ghost" to="/account/payment-methods">
            Сменить карту
          </Link>
        )}
        {canOfferAnnual && (
          <button className="rs-sub-btn rs-sub-btn--ghost" type="button" onClick={handleOpenAnnualOffer} disabled={Boolean(paymentPlan)}>
            Перейти на годовой тариф
          </button>
        )}
        {isCancellationScheduled ? (
          <button className="rs-sub-btn rs-sub-btn--primary" type="button" onClick={handleResume} disabled={resuming}>
            {resuming ? "Возобновляем..." : "Возобновить подписку"}
          </button>
        ) : (
          <button className="rs-sub-btn rs-sub-btn--warn" type="button" onClick={handleOpenCancelReason} disabled={canceling}>
            {canceling ? "Отмена..." : isTrialAutopay ? "Отменить автосписание" : "Отменить подписку"}
          </button>
        )}
      </div>
    );
  }, [canceling, handleOpenAnnualOffer, handleOpenCancelReason, handleResume, isAnnualPlan, isCancellationScheduled, isNonRenewingPromoAccess, isTrialAutopay, paymentPlan, resuming, statusData?.can_cancel]);

  // Подписка куплена в App Store или Google Play: только статус и подсказка, без оплаты и управления.
  const storeSource = loading ? null : storeSubscriptionSource(statusData);
  if (storeSource) {
    const store = STORE_SUBSCRIPTIONS[storeSource as keyof typeof STORE_SUBSCRIPTIONS];
    const storeExpires = formatDate(statusData?.entitlement?.expires_at);
    return (
      <section className="account-panel-v2 account-subscription-panel is-active-subscription" aria-labelledby="account-subscription-heading">
        <header className="account-panel-v2__header">
          <h2 id="account-subscription-heading" className="account-panel-v2__title">
            Моя подписка
          </h2>
        </header>
        <div className="account-subscription-v2">
          <section className="rs-sub rs-sub--store" aria-label={store.title}>
            <div className="rs-sub__band">
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.7a1 1 0 0 0-1.4-1.4L9 10.2 7.7 8.9a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z" clipRule="evenodd" />
              </svg>
              {STORE_STATUS_LABEL}
            </div>
            <div className="rs-sub__head">
              <h3 className="rs-sub__plan">{store.title}</h3>
            </div>
            {storeExpires && (
              <div className="rs-sub__next">
                <div>
                  <span className="rs-sub__label">Действует до</span>
                  <strong className="rs-sub__date">{storeExpires}</strong>
                </div>
              </div>
            )}
            <p className="rs-sub__hint">{store.hint}</p>
            <div className="rs-sub__actions">
              <a className="rs-sub-btn rs-sub-btn--ghost" href={store.linkUrl} target="_blank" rel="noopener noreferrer">
                {store.linkLabel}
              </a>
            </div>
          </section>
        </div>
      </section>
    );
  }

  return (
    <section className={`account-panel-v2 account-subscription-panel${isActive ? " is-active-subscription" : ""}${showAnnualOffer ? " is-annual-upgrade" : ""}`} aria-labelledby="account-subscription-heading">
      <header className="account-panel-v2__header">
        <h2 id="account-subscription-heading" className="account-panel-v2__title">
          {pageTitle}
        </h2>
        {showRenewCheckout && (
          <p className="account-panel-v2__subtitle">Выберите месячный или годовой тариф</p>
        )}
        {isActive && !showAnnualOffer && (
          <p className="account-panel-v2__subtitle">
            {isNonRenewingPromoAccess ? "Доступ активен до окончания промопериода" : "Управляйте тарифом и следите за продлением"}
          </p>
        )}
        {showAnnualOffer && (
          <p className="account-panel-v2__subtitle">Сейчас у Вас месячный план — {formatRub(currentMonthlyPriceRub)}/мес</p>
        )}
      </header>

      {loading && <SubscriptionSkeleton />}

      {!loading && (
        <div className="account-subscription-v2">
          {giftSales && <Link to="/gift" className="account-subscription-v2__btn-history">Подарить подписку →</Link>}
          {showAnnualOffer && (
            <div className="account-subscription-v2__annual-upgrade" aria-label="Переход на годовой тариф">
              <div className="account-subscription-v2__annual-toolbar">
                <button
                  className="account-subscription-v2__annual-back"
                  type="button"
                  onClick={() => setAnnualOfferOpen(false)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                    <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Назад
                </button>
                <span className="account-subscription-v2__annual-current">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                    <path d="M7 3v4M17 3v4M4 9h16" strokeLinecap="round" strokeLinejoin="round" />
                    <rect x="4" y="5" width="16" height="16" rx="3" />
                  </svg>
                  Текущий план: месяц
                </span>
              </div>

              <div className="account-subscription-v2__annual-card">
                <div className="account-subscription-v2__annual-content">
                  <span className="account-subscription-v2__annual-badge">
                    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="m10 1.8 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L10 1.8Z" />
                    </svg>
                    Самый выгодный
                  </span>
                  <h3>Годовой тариф</h3>
                  <div className="account-subscription-v2__annual-price">
                    <strong>1 490 ₽</strong>
                    <span>/год</span>
                  </div>
                  <div className="account-subscription-v2__annual-month">
                    <b>124 ₽/мес</b>
                    <s>{formatRub(currentMonthlyPriceRub)}/мес</s>
                  </div>
                  <div className="account-subscription-v2__annual-saving">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M22 7H2v5h20V7ZM12 22V7" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M12 7H7.5A2.5 2.5 0 1 1 12 4.5V7Zm0 0h4.5A2.5 2.5 0 1 0 12 4.5V7Z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Экономия {formatRub(Math.max(0, currentMonthlyPriceRub * 12 - 1490))} в год
                  </div>
                </div>

                <div className="account-subscription-v2__annual-visual" aria-hidden="true">
                  <svg viewBox="0 0 180 150" fill="none">
                    <path d="M114 35c22 3 39 21 39 45 0 29-25 51-58 51-34 0-61-21-61-49 0-26 22-47 51-48 7-11 21-18 29 1Z" fill="#f2f4ea" />
                    <path d="M68 42h58a8 8 0 0 1 8 8v55a8 8 0 0 1-8 8H68a8 8 0 0 1-8-8V50a8 8 0 0 1 8-8Z" fill="#fff8f3" stroke="#d5c8ae" strokeWidth="3" />
                    <path d="M60 58h74" stroke="#5f6e49" strokeWidth="13" />
                    <path d="M78 34v18M100 34v18M122 34v18" stroke="#5f6e49" strokeWidth="8" strokeLinecap="round" />
                    <circle cx="97" cy="86" r="22" fill="#5f6e49" />
                    <path d="m86 86 8 8 17-19" stroke="#fff8f3" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="136" cy="105" r="17" fill="#e0bd79" stroke="#fff8f3" strokeWidth="5" />
                    <path d="M131 106h10M131 99h7a6 6 0 0 1 0 12h-7V96" stroke="#fff8f3" strokeWidth="4" strokeLinecap="round" />
                    <circle cx="153" cy="91" r="14" fill="#d8ae65" stroke="#fff8f3" strokeWidth="4" />
                    <path d="M149 92h8M149 86h5a5 5 0 0 1 0 10h-5V84" stroke="#fff8f3" strokeWidth="3" strokeLinecap="round" />
                    <path d="M43 38c-10-12-16-23-16-23M39 48c-14-4-25-9-31-15M145 31c9-11 17-18 26-22M151 42c12-5 22-8 30-8" stroke="#a8b88a" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              <div className="account-subscription-v2__annual-summary">
                <span className="account-subscription-v2__annual-summary-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path d="M4 19V5M4 19h16M8 16v-4M12 16V8M16 16v-7M8 12l4-4 4 1 4-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <p>
                  При помесячной оплате за год: <s>2 388 ₽</s>
                  <br />
                  С годовым тарифом: <b>1 490 ₽</b>
                </p>
              </div>

              <p className="account-subscription-v2__annual-note">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 10v6M12 7.5h.01" strokeLinecap="round" />
                </svg>
                Можно перейти на годовой тариф в любой момент. Автопродление можно отключить позже.
              </p>

              <div className="account-subscription-v2__annual-actions">
                <button
                  className="account-subscription-v2__annual-primary"
                  type="button"
                  onClick={handleAnnualUpgrade}
                  disabled={Boolean(paymentPlan)}
                >
                  {paymentPlan === "year" ? "Переходим..." : "Перейти на годовой за 1 490 ₽"}
                </button>
                <button
                  className="account-subscription-v2__annual-secondary"
                  type="button"
                  onClick={() => setAnnualOfferOpen(false)}
                  disabled={Boolean(paymentPlan)}
                >
                  Оставить месячный тариф
                </button>
              </div>
            </div>
          )}

          {!showAnnualOffer && (
            <>
          {(isActive || ((isExpired || isCanceled) && !showRenewCheckout)) && (
            <div className={`account-subscription-v2__card ${isActive ? 'is-active' : 'is-expired'}`}>
              <div className="account-subscription-v2__mobile-surface">
                {isActive ? (
                  <>
                    <section className="rs-sub" aria-label="Текущая подписка">
                      <div className={`rs-sub__band${isCancellationScheduled ? " is-muted" : ""}`}>
                        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.7a1 1 0 0 0-1.4-1.4L9 10.2 7.7 8.9a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z" clipRule="evenodd" />
                        </svg>
                        {isCancellationScheduled ? "Отмена оформлена" : isTrialAutopay ? "Пробный период" : "Активна"}
                      </div>
                      <div className="rs-sub__head">
                        <h3 className="rs-sub__plan">{activePlanTitle}</h3>
                        <p className="rs-sub__price">
                          <b>{activePlanPrice}</b>
                          {activePlanPeriod && <em>{activePlanPeriod}</em>}
                        </p>
                      </div>
                      <div className="rs-sub__next">
                        <div>
                          <span className="rs-sub__label">{activeDate.label}</span>
                          <strong className="rs-sub__date">{activeDate.value}</strong>
                        </div>
                        <div className="rs-sub__meta">
                          {activeDate.meta.map((line) => (
                            <span key={line}>{line}</span>
                          ))}
                        </div>
                      </div>
                      {renderActiveSubscriptionAction()}
                    </section>

                    <div className="rs-sub__notes">
                      {!isAnnualPlan && !isNonRenewingPromoAccess && (
                        <p className="rs-sub__note">Хотите сэкономить? Годовая подписка стоит {formatRub(1490)}: это {formatRub(124)} в месяц</p>
                      )}
                      <p className="rs-sub__note">
                        Будем благодарны за{" "}
                        <a href="https://restaurantsecret.ru/feedback" target="_blank" rel="noreferrer">
                          отзыв, идеи и рекомендации
                        </a>
                      </p>
                    </div>
                  </>
                ) : (
                  isPaymentRetryScheduled ? (
                    <div className="account-subscription-v2__retry-card">
                      <div className="account-subscription-v2__retry-visual" aria-hidden="true">
                        <img src={subscriptionExpiredPng} alt="" />
                      </div>
                      <div className="account-subscription-v2__retry-content">
                        <span className="account-subscription-v2__retry-label">Платёж не прошёл</span>
                        <h3>{isCardUpdateRequired ? "Необходимо обновить данные карты" : "Не удалось продлить подписку"}</h3>
                        {isCardUpdateRequired ? (
                          <p className="account-subscription-v2__retry-description">
                            Добавьте новую карту до <strong>{formatDate(statusData?.next_charge_at) ?? "конца ожидания"}</strong>.
                            Мы спишем с неё {statusPrice > 0 ? formatRub(statusPrice) : "оплату"} в течение часа, и КБЖУ в меню снова откроется.
                          </p>
                        ) : (
                          <p className="account-subscription-v2__retry-description">
                            Мы повторим списание <strong>{formatDate(statusData?.next_charge_at) ?? "в ближайшее время"}</strong>.{" "}
                            {retryPay
                              ? "Ждать не обязательно: Вы можете оплатить сейчас, в том числе другой картой."
                              : "До этого времени можно проверить карту или отменить повторную попытку."}
                          </p>
                        )}
                        <div className="account-subscription-v2__retry-actions">
                          {isCardUpdateRequired ? (
                            <Link className="account-subscription-v2__btn-renew" to="/account/payment-methods">
                              Обновить данные карты
                            </Link>
                          ) : retryPay && currentUiPlan ? (
                            <button
                              className="account-subscription-v2__btn-renew"
                              type="button"
                              onClick={() => createPayment(currentUiPlan)}
                              disabled={Boolean(paymentPlan)}
                            >
                              {paymentPlan ? "Переходим к оплате…" : retryPay.button}
                            </button>
                          ) : (
                            <button
                              className="account-subscription-v2__btn-renew"
                              type="button"
                              onClick={handleOpenRenewCheckout}
                              disabled={Boolean(paymentPlan)}
                            >
                              Возобновить подписку
                            </button>
                          )}
                          <button
                            className="account-subscription-v2__retry-cancel"
                            type="button"
                            onClick={handleOpenCancelReason}
                            disabled={canceling}
                          >
                            {canceling ? "Отменяем..." : isCardUpdateRequired ? "Отменить автосписание" : "Отменить повторное списание"}
                          </button>
                        </div>
                        {retryPay && (
                          <p className="account-subscription-v2__retry-note">
                            {retryPay.text}{" "}
                            <a href="https://restaurantsecret.ru/legal" target="_blank" rel="noopener noreferrer">
                              Пользовательское соглашение
                            </a>
                          </p>
                        )}
                        <p className="account-subscription-v2__retry-note">
                          После отмены новых попыток списания не будет
                        </p>
                      </div>
                    </div>
                  ) : (
                  <>
                    <div className="account-subscription-v2__floating-frame account-subscription-v2__floating-frame--expired">
                      <h3 className="account-subscription-v2__floating-title account-subscription-v2__floating-title--center">{expiredTitle}</h3>
                      <p className="account-subscription-v2__expired-description">{expiredDescription}</p>
                      <button
                        className="account-subscription-v2__btn-renew"
                        type="button"
                        onClick={handleOpenRenewCheckout}
                        disabled={Boolean(paymentPlan)}
                      >
                        Возобновить подписку
                      </button>
                    </div>
                    <div className="account-subscription-v2__mobile-illus account-subscription-v2__mobile-illus--expired">
                      <img
                        src={subscriptionExpiredPng}
                        alt=""
                      />
                    </div>
                    <p className="account-subscription-v2__notice account-subscription-v2__notice--expired">
                      Чтобы и дальше продолжать пользоваться Премиум функциями, обновите подписку
                    </p>
                  </>
                  )
                )}

                {showHistory && !isActive && (
                  <div className="account-subscription-v2__card-history">
                    <Link to="/account/subscription/history" className="account-subscription-v2__btn-history">
                      История подписок
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {isNeverSubscribed && (
            <div className="account-subscription-v2__intro">
              <SubscriptionPlans
                selectedPlan={selectedPlan}
                onSelectPlan={handleSelectPlan}
                onProceed={handleProceed}
                onQuotePromo={handleQuotePromo}
                onRedeemPromo={handleRedeemPromo}
                onResetPromo={handleResetPromo}
                loading={promoLoading || Boolean(paymentPlan)}
                promoError={promoErrorLabel}
                promoQuote={promoQuote}
                showTrialPricing
              />
            </div>
          )}

          {showRenewCheckout && (
            <div className="account-subscription-v2__intro account-subscription-v2__intro--renew">
              <SubscriptionPlans
                selectedPlan={selectedPlan}
                onSelectPlan={handleSelectPlan}
                onProceed={handleProceed}
                onQuotePromo={handleQuotePromo}
                onRedeemPromo={handleRedeemPromo}
                onResetPromo={handleResetPromo}
                loading={promoLoading || Boolean(paymentPlan)}
                promoError={promoErrorLabel}
                promoQuote={promoQuote}
              />
            </div>
          )}
          </>
          )}

          {serviceError ? (
            <ServiceUnavailable onRetry={fetchStatus} />
          ) : error && (
            <div className="account-subscription-v2__error-box" role="alert">
              <p>{error}</p>
            </div>
          )}

          {/* Note: promoErrorLabel is now passed into components, but if we need a global error box we can keep it here or remove if redundant */}
          {paymentError && (
            <div className="account-subscription-v2__error-box" role="alert">
              <p>{paymentError}</p>
            </div>
          )}
        </div>
      )}

      {isCancelReasonOpen && (
        <div
          className="subscription-cancel-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subscription-cancel-modal-title"
          aria-describedby="subscription-cancel-modal-description"
          onMouseDown={handleCloseCancelReason}
        >
          <div className="subscription-cancel-modal__dialog" onMouseDown={(event) => event.stopPropagation()}>
            <button
              className="subscription-cancel-modal__close"
              type="button"
              onClick={handleCloseCancelReason}
              disabled={canceling}
              aria-label="Закрыть"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {cancelStep === "app" ? (
              <>
                <div className="subscription-cancel-modal__header">
                  <h3 id="subscription-cancel-modal-title" className="subscription-cancel-modal__title">
                    Вы уже пробовали это?
                  </h3>
                  <p id="subscription-cancel-modal-description" className="subscription-cancel-modal__description">
                    Всё это входит в вашу подписку и ждёт в приложении
                  </p>
                </div>
                <ul className="cab-cancel-list">
                  {APP_SCREENS.map((feature) => <li key={feature}>{feature}</li>)}
                </ul>
                <a
                  className="cab-button cab-button--primary"
                  href={appUrlForDevice()}
                  onClick={() => analytics.track("cabinet_app_click", { store: "cancel_step" })}
                >
                  Открыть приложение
                </a>
                <button className="cab-cancel-anyway" type="button" onClick={() => setCancelStep("reason")}>
                  Всё равно отменить
                </button>
              </>
            ) : (
              <>
            <div className="subscription-cancel-modal__header">
              <h3 id="subscription-cancel-modal-title" className="subscription-cancel-modal__title">
                Жаль, что Вы уходите 😔
              </h3>
              <p id="subscription-cancel-modal-description" className="subscription-cancel-modal__description">
                Что стало основной причиной? Ответ займет всего несколько секунд
              </p>
            </div>

            <div className="subscription-cancel-modal__options" role="radiogroup" aria-label="Основная причина отмены подписки">
              {CANCELLATION_REASONS.map((reason) => {
                const isSelected = cancelReason === reason.value;

                return (
                  <label
                    key={reason.value}
                    className={`subscription-cancel-modal__option${isSelected ? " is-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="subscription-cancel-reason"
                      value={reason.value}
                      checked={isSelected}
                      onChange={() => {
                        setCancelReason(reason.value);
                        if (reason.value !== "other") {
                          setCancelReasonDetails("");
                        }
                      }}
                      disabled={canceling}
                    />
                    <span className={`subscription-cancel-modal__option-icon subscription-cancel-modal__option-icon--${reason.value}`}>
                      <CancellationReasonIcon reason={reason.value} />
                    </span>
                    <span className="subscription-cancel-modal__option-label">{reason.label}</span>
                  </label>
                );
              })}
            </div>

            {cancelReason === "other" && (
              <label className="subscription-cancel-modal__details">
                <span>Расскажите коротко, что стало причиной</span>
                <input
                  type="text"
                  value={cancelReasonDetails}
                  onChange={(event) => setCancelReasonDetails(event.target.value)}
                  placeholder="Например: не подошел формат"
                  maxLength={500}
                  disabled={canceling}
                  autoFocus
                />
              </label>
            )}

            {cancelStep === "confirm" && (
              <p className="subscription-cancel-modal__confirm" role="status">
                {expiresLabel
                  ? `Доступ сохранится до ${expiresLabel}. Дальше подписка не продлится и деньги больше не спишутся.`
                  : "Доступ сохранится до конца оплаченного периода. Дальше подписка не продлится и деньги больше не спишутся."}
              </p>
            )}

            <div className="subscription-cancel-modal__actions">
              <button
                className="subscription-cancel-modal__secondary"
                type="button"
                onClick={handleCloseCancelReason}
                disabled={canceling}
              >
                Оставить подписку
              </button>
              {cancelStep === "reason" ? (
                <button
                  className="subscription-cancel-modal__primary"
                  type="button"
                  onClick={() => setCancelStep("confirm")}
                  disabled={!cancelReason}
                >
                  Продолжить
                </button>
              ) : (
                <button
                  className="subscription-cancel-modal__primary"
                  type="button"
                  onClick={handleCancel}
                  disabled={!cancelReason || canceling}
                >
                  {canceling ? "Отмена..." : isTrialAutopay ? "Отменить автосписание" : "Отменить подписку"}
                </button>
              )}
            </div>
              </>
            )}
          </div>
        </div>
      )}

    </section>
  );
}
