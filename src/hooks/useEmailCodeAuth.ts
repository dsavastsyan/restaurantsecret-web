// Вход по почте и коду: общая логика страницы входа и окна «Вход и подписка».
// Порядок запросов тот же, что был на странице входа: request-otp -> verify-otp -> consent/communications.
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiPost } from "@/lib/api";
import { buildVerifyOtpBody } from "@/lib/signupMenu.js";
import { buildConsentBody, OTP_RESEND_SECONDS } from "@/lib/subscribeFlow.js";
import { isServiceUnavailableError } from "@/lib/serviceUnavailable.js";
import { analytics } from "@/services/analytics";
import { selectSetToken, useAuth } from "@/store/auth";

const OTP_RATE_LIMIT_SECONDS = 10 * 60;

export const AUTH_ERRORS = {
  invalidEmail: "Укажите корректный e-mail",
  consentRequired: "Для входа нужно согласие на обработку персональных данных",
  network: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз",
  sendFailed: "Не удалось отправить код",
  tooManyRequests: "Слишком много запросов. Попробуйте снова через 10 минут.",
  codeFormat: "Введите код из письма",
  wrongCode: "Неверный код. Проверьте письмо и попробуйте ещё раз",
  verifyFailed: "Не удалось подтвердить код",
} as const;

type Source = "login" | "subscribe_modal" | "subscribe_page";

type Options = {
  source: Source;
  // Вызывается после верного кода, когда токен уже сохранён.
  onAuthenticated: (token: string, info: { created: boolean }) => void;
};

const trackFailure = (eventName: string, reason: string, source: Source, error?: unknown) => {
  const status = error instanceof ApiError ? error.status : undefined;
  analytics.track(eventName, { reason, source_page: source, error_status: status || undefined });
};

export function useEmailCodeAuth({ source, onAuthenticated }: Options) {
  const setToken = useAuth(selectSetToken);
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [pdnConsent, setPdnConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(0);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [timer]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return;
    const id = setTimeout(() => setRateLimitSeconds((s) => Math.max(s - 1, 0)), 1000);
    return () => clearTimeout(id);
  }, [rateLimitSeconds]);

  useEffect(() => {
    if (rateLimitSeconds === 0 && error === "otp_rate_limit") setError(null);
  }, [error, rateLimitSeconds]);

  // Подсказка про согласие исчезает, как только галочку поставили.
  useEffect(() => {
    if (pdnConsent) setError((current) => (current === AUTH_ERRORS.consentRequired ? null : current));
  }, [pdnConsent]);

  const rateLimited = rateLimitSeconds > 0;
  const errorMessage =
    error === "otp_rate_limit"
      ? `Слишком много попыток. Попробуйте снова через ${Math.ceil(rateLimitSeconds / 60)} мин.`
      : error;

  const sendCode = useCallback(async () => {
    setError(null);
    setServiceError(null);
    if (!email || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(AUTH_ERRORS.invalidEmail);
      trackFailure("otp_request_failed", "invalid_email", source);
      return;
    }
    if (!pdnConsent) {
      setError(AUTH_ERRORS.consentRequired);
      trackFailure("otp_request_failed", "consent_required", source);
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost<{ ok?: boolean; message?: string }>("/auth/request-otp", { email: email.trim() });
      if (res?.ok) {
        setStep("code");
        setTimer(OTP_RESEND_SECONDS);
        setRateLimitSeconds(0);
        analytics.track("otp_request", { source_page: source });
        analytics.track("subscribe_code_requested", { source_page: source });
      } else {
        setError(res?.message || AUTH_ERRORS.sendFailed);
        trackFailure("otp_request_failed", "api_rejected", source);
      }
    } catch (err) {
      if (isServiceUnavailableError(err)) setServiceError(err);
      if (err instanceof ApiError) {
        setError(err.status === 429 ? AUTH_ERRORS.tooManyRequests : AUTH_ERRORS.sendFailed);
        trackFailure("otp_request_failed", err.status === 429 ? "rate_limited" : "request_failed", source, err);
      } else {
        setError(AUTH_ERRORS.network);
        trackFailure("otp_request_failed", "network", source);
      }
    } finally {
      setLoading(false);
    }
  }, [email, pdnConsent, source]);

  const verifyCode = useCallback(async () => {
    setError(null);
    setServiceError(null);
    if (!code || code.length < 4) {
      setError(AUTH_ERRORS.codeFormat);
      trackFailure("otp_verify_failed", "invalid_code_format", source);
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost<{
        ok?: boolean;
        access_token?: string;
        created?: boolean;
        message?: string;
        communication_consents_required?: boolean;
      }>("/auth/verify-otp", buildVerifyOtpBody(email.trim(), code));
      if (res?.ok && res?.access_token) {
        const token = res.access_token;
        // Согласия сохраняем сразу, пока человек на этом же шаге. Неудача не должна ломать оплату:
        // без записи сервер спросит выбор ещё раз при следующем входе.
        if (res.communication_consents_required === true) {
          try {
            await apiPost("/api/consent/communications", buildConsentBody(marketingConsent), token);
          } catch (consentError) {
            trackFailure("consent_save_failed", "request_failed", source, consentError);
          }
        }
        if (res.created) {
          analytics.reachGoal("signup_completed", { source_page: source });
          analytics.track("signup_completed", { source_page: source });
        }
        analytics.track("login_success", { source_page: source });
        analytics.track("subscribe_code_verified", { source_page: source });
        setToken(token);
        analytics.recordPolicyAcceptance();
        analytics.identify();
        onAuthenticated(token, { created: res.created === true });
      } else {
        setError(res?.message || AUTH_ERRORS.wrongCode);
        trackFailure("otp_verify_failed", "invalid_code", source);
      }
    } catch (err) {
      if (isServiceUnavailableError(err)) setServiceError(err);
      if (err instanceof ApiError && err.status === 429) {
        setRateLimitSeconds(OTP_RATE_LIMIT_SECONDS);
        setError("otp_rate_limit");
        trackFailure("otp_verify_failed", "rate_limited", source, err);
      } else if (err instanceof ApiError && err.status === 400) {
        setError(AUTH_ERRORS.wrongCode);
        trackFailure("otp_verify_failed", "invalid_code", source, err);
      } else if (err instanceof ApiError) {
        setError(AUTH_ERRORS.verifyFailed);
        trackFailure("otp_verify_failed", "request_failed", source, err);
      } else {
        setError(AUTH_ERRORS.network);
        trackFailure("otp_verify_failed", "network", source);
      }
    } finally {
      setLoading(false);
    }
  }, [code, email, marketingConsent, onAuthenticated, setToken, source]);

  const resend = useCallback(() => {
    if (timer > 0 || loading) return;
    void sendCode();
  }, [loading, sendCode, timer]);

  const backToEmail = useCallback(() => {
    if (loading) return;
    setStep("email");
    setCode("");
    setError(null);
    setServiceError(null);
    setTimer(0);
    setRateLimitSeconds(0);
  }, [loading]);

  return {
    email,
    setEmail,
    step,
    code,
    setCode: (value: string) => setCode(value.replace(/\D/g, "").slice(0, 6)),
    pdnConsent,
    setPdnConsent,
    marketingConsent,
    setMarketingConsent,
    errorMessage,
    hasError: Boolean(error),
    serviceError,
    loading,
    timer,
    rateLimited,
    sendCode,
    verifyCode,
    resend,
    backToEmail,
  };
}
