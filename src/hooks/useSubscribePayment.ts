// Оплата из окна «Вход и подписка». Запросы и порядок те же, что были на странице кабинета:
// пробный период: /api/payment-methods/attach с промокодом RS7FREE; иначе /api/payments/create.
// Возврат из ЮKassa на /account/subscription: там уже есть опрос sync-trial и сообщение «Подписка оформлена».
import { useCallback, useRef, useState } from "react";
import { ApiError, apiPost, attachPaymentMethod, isUnauthorizedError } from "@/lib/api";
import { paymentAttribution } from "@/lib/paymentAttribution";
import { analytics } from "@/services/analytics";
import { rememberSubscriptionReturnTo } from "@/lib/subscriptionCta";
import { PENDING_TRIAL_PAYMENT_KEY, TRIAL_PROMO_CODE } from "@/lib/subscribeFlow.js";

export type PayPlan = "monthly" | "annual";

const PAYMENT_FAILED = "Не удалось перейти к оплате. Попробуйте ещё раз";
const TRIAL_FAILED = "Не удалось начать пробный период. Попробуйте ещё раз";

const ERROR_BY_CODE: Record<string, string> = {
  intro_trial_unavailable: "Пробный период доступен только тем, у кого ещё не было подписки",
  trial_requires_card_binding: "Для пробного периода нужно привязать карту",
};

type Options = {
  token: string | null;
  returnTo?: string | null;
  source: "subscribe_modal" | "subscribe_page";
  onUnauthorized: () => void;
};

export function useSubscribePayment({ token, returnTo, source, onUnauthorized }: Options) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const pay = useCallback(
    async (plan: PayPlan, trial: boolean) => {
      if (!token || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      if (returnTo) rememberSubscriptionReturnTo(returnTo);

      const flow = trial ? "intro_trial" : "initial";
      analytics.track("subscribe_payment_started", { plan, payment_flow: flow, source_page: source });
      analytics.reachGoal(trial ? "payment_method_attach_started" : "checkout_started");

      try {
        const res = trial
          ? await attachPaymentMethod(token, {
              promo_code: TRIAL_PROMO_CODE,
              plan,
              return_url: `${window.location.origin}/account/subscription`,
            })
          : await apiPost<{ confirmation_url?: string; payment_id?: string }>(
              "/api/payments/create",
              { plan, autopay_consent: true, attribution: paymentAttribution() },
              token,
            );
        const url = typeof res?.confirmation_url === "string" ? res.confirmation_url.trim() : "";
        if (!url) {
          analytics.track("subscribe_payment_failed", { plan, payment_flow: flow, source_page: source, reason: "no_url" });
          setError(trial ? TRIAL_FAILED : PAYMENT_FAILED);
          return;
        }
        try {
          sessionStorage.setItem("rs_checkout_plan", plan === "annual" ? "year" : "month");
          if (res.payment_id) sessionStorage.setItem("rs_checkout_payment_id", res.payment_id);
          if (trial && res.payment_id) sessionStorage.setItem(PENDING_TRIAL_PAYMENT_KEY, res.payment_id);
        } catch {
          /* хранилище недоступно: оплата всё равно пойдёт */
        }
        analytics.track("payment_redirect_opened", { payment_id: res.payment_id || null, plan, payment_flow: flow, source_page: source });
        // Даём аналитике отправить событие до ухода на страницу ЮKassa.
        await new Promise((resolve) => setTimeout(resolve, 400));
        window.location.href = url;
      } catch (err) {
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        const code = err instanceof ApiError && err.payload && typeof err.payload === "object"
          ? (err.payload as { error?: string }).error
          : undefined;
        analytics.track("subscribe_payment_failed", { plan, payment_flow: flow, source_page: source, reason: code || "request_error" });
        setError((code && ERROR_BY_CODE[code]) || (trial ? TRIAL_FAILED : PAYMENT_FAILED));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [onUnauthorized, returnTo, source, token],
  );

  return { pay, busy, error, clearError: () => setError(null) };
}
