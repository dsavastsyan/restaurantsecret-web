// src/pages/Login.tsx
// Вход по почте и коду. Согласия стоят на экране с почтой, отдельного шага согласий нет (макеты 03.12.2026).
import { useCallback, useMemo, type CSSProperties } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { resetImmersiveViewport, useImmersiveViewport } from "@/hooks/useImmersiveViewport";
import { useEmailCodeAuth } from "@/hooks/useEmailCodeAuth";
import { rememberSubscriptionReturnTo, SUBSCRIPTION_CHECKOUT_PATH } from "@/lib/subscriptionCta";
import { useSubscriptionStore, selectFetchStatus } from "@/store/subscription";
import { CodeStep, EmailStep } from "@/components/auth/EmailCodeSteps";
import loginArt from "@/assets/login/login-art-app.jpg";

const normalizeAppPath = (value: unknown) => {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  return value;
};

const toPathFromLocationState = (value: unknown) => {
  if (value && typeof value === "object" && "pathname" in value) {
    const locationLike = value as { pathname?: unknown; search?: unknown };
    const pathname = typeof locationLike.pathname === "string" ? locationLike.pathname : "";
    const search = typeof locationLike.search === "string" ? locationLike.search : "";
    return normalizeAppPath(pathname + search);
  }

  return normalizeAppPath(value);
};

export default function LoginPage() {
  const fetchSubscriptionStatus = useSubscriptionStore(selectFetchStatus);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const redirectTo = useMemo(() => {
    const from = toPathFromLocationState(location.state?.from);
    const queryNextPath = normalizeAppPath(searchParams.get("next"));
    if (queryNextPath) return queryNextPath;
    if (from) return from;
    return "/account";
  }, [location.state, searchParams]);

  const returnTo = useMemo(() => {
    const stateReturnTo = toPathFromLocationState(location.state?.returnTo);
    if (stateReturnTo && stateReturnTo !== "/login" && stateReturnTo !== SUBSCRIPTION_CHECKOUT_PATH) {
      return stateReturnTo;
    }

    const queryReturnTo = normalizeAppPath(searchParams.get("returnTo"));
    if (queryReturnTo && queryReturnTo !== "/login" && queryReturnTo !== SUBSCRIPTION_CHECKOUT_PATH) {
      return queryReturnTo;
    }

    return null;
  }, [location.state, searchParams]);

  const onAuthenticated = useCallback(
    async (token: string) => {
      let nextPath = redirectTo;
      if (redirectTo === SUBSCRIPTION_CHECKOUT_PATH && returnTo) {
        rememberSubscriptionReturnTo(returnTo);
        const hasActiveSubscription = await fetchSubscriptionStatus(token);
        if (hasActiveSubscription) nextPath = returnTo;
      }
      resetImmersiveViewport({ blurActiveElement: true });
      navigate(nextPath, { replace: true });
    },
    [fetchSubscriptionStatus, navigate, redirectTo, returnTo],
  );

  const auth = useEmailCodeAuth({
    source: "login",
    onAuthenticated: (token) => {
      void onAuthenticated(token);
    },
  });

  useImmersiveViewport(`${location.key}:${auth.step}`);

  const isCodeStep = auth.step === "code";

  return (
    <div
      className={`rsa-theme rsa-page ${isCodeStep ? "" : "rsa-page--enter"}`}
      style={{ backgroundImage: `url(${loginArt})` } as CSSProperties}
    >
      <div className="rsa-card">
        <h1 className="rsa-title">{isCodeStep ? "Введите код из письма" : "Войти"}</h1>
        {!isCodeStep && <p className="rsa-subtitle">Введите почту, и мы пришлём код. Пароль не нужен</p>}
        {isCodeStep ? <CodeStep auth={auth} submitLabel="Войти" /> : <EmailStep auth={auth} />}
      </div>
    </div>
  );
}
