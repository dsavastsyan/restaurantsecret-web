import AnyEatLogo from "@/components/AnyEatLogo";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiGet, apiPostAuth, isUnauthorizedError } from "@/lib/api";
import { useAuth } from "@/store/auth";
import "./cabinet.css";

export type Sub = {
  plan: string;
  status: string;
  expires_at: string;
  expired: boolean;
  payment_provider?: string | null;
  payment_method?: string | null;
  provider?: string | null;
  gateway?: string | null;
};
export type Me = {
  ok: boolean;
  user?: {
    id: string;
    email: string;
    first_name?: string | null;
    profile_about?: string | null;
    created_at: string;
    onboarding_completed?: boolean;
    onboarding_completed_at?: string | null;
    subscription: Sub | null;
  };
};

export type AccountOutletContext = {
  me: Me | null;
  sub: Sub | null;
  daysLeft: number | null;
  reload: () => Promise<void>;
  token: string | null;
  isLoading: boolean;
  error: string | null;
};

export default function AccountLayout() {
  const navigate = useNavigate();
  const { accessToken, logout } = useAuth((state) => ({
    accessToken: state.accessToken,
    logout: state.logout,
  }));
  const location = useLocation();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(accessToken));
  const [error, setError] = useState<string | null>(null);

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const handleOpenLogoutModal = useCallback(() => {
    setIsLogoutModalOpen(true);
  }, []);

  const handleCloseLogoutModal = useCallback(() => {
    if (isLoggingOut) return;
    setIsLogoutModalOpen(false);
  }, [isLoggingOut]);

  const handleConfirmLogout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      if (accessToken) {
        const response = await apiPostAuth("/auth/logout", undefined, accessToken);
        if (!response.ok) {
          console.error("Logout request failed", response.status);
        }
      }
    } catch (error) {
      console.error("Failed to log out", error);
    } finally {
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
      logout();
      navigate("/login", { replace: true });
    }
  }, [accessToken, logout, navigate]);

  const load = useCallback(async () => {
    if (!accessToken) {
      setMe(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await apiGet<Me>("/users/me", accessToken);
      if (!response?.ok) {
        throw new Error("ME_NOT_OK");
      }
      setMe(response);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        logout();
        setMe(null);
        setError(null);
        return;
      }
      console.error("Failed to load account data", err);
      setMe((prev) => prev);
      setError("Не удалось загрузить данные. Попробуйте обновить страницу.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, logout]);


  const sub = me?.user?.subscription || null;

  useEffect(() => {
    void load();
  }, [load]);

  const daysLeft = useMemo(() => {
    if (!sub?.expires_at) return null;
    const expiresAt = new Date(sub.expires_at).getTime();
    const diff = Math.ceil((expiresAt - Date.now()) / 86400000);
    return Math.max(0, diff);
  }, [sub?.expires_at]);

  const outletContext: AccountOutletContext = useMemo(
    () => ({
      me,
      sub,
      daysLeft,
      reload: load,
      token: accessToken || null,
      isLoading: loading,
      error,
    }),
    [me, sub, daysLeft, load, accessToken, loading, error]
  );

  if (!accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Главный экран кабинета рисуется сам, остальные страницы (подписка, карты, история) открываются окном поверх него.
  const isHome = location.pathname.replace(/\/$/, "") === "/account";

  return (
    <div className="cab">
      <header className="cab-header">
        <Link to="/" aria-label="На главную страницу AnyEat" className="cab-header__brand">
          <AnyEatLogo />
        </Link>
        <nav className="cab-header__links">
          <Link to="/catalog">Рестораны</Link>
          <button type="button" onClick={handleOpenLogoutModal}>Выйти</button>
        </nav>
      </header>

      {isHome ? (
        <Outlet context={outletContext} />
      ) : (
        <div className="cab-window account">
          <div className="cab-window__bar">
            <span className="cab-window__badge">Premium</span>
            <Link to="/account" className="cab-window__close">Закрыть</Link>
          </div>
          <div className="account__content">
            <Outlet context={outletContext} />
          </div>
        </div>
      )}

      {isLogoutModalOpen && (
        <div
          className="logout-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          aria-describedby="logout-modal-description"
        >
          <div className="logout-modal__dialog">
            <h3 id="logout-modal-title" className="logout-modal__title">
              Вы уверены, что хотите выйти?
            </h3>
            <p id="logout-modal-description" className="logout-modal__description">
              Вы всегда сможете вернуться, используя свою почту.
            </p>
            <div className="logout-modal__actions">
              <button
                type="button"
                className="account-button account-button--outline"
                onClick={handleCloseLogoutModal}
                disabled={isLoggingOut}
              >
                Отмена
              </button>
              <button
                type="button"
                className="account-button account-button--danger"
                onClick={handleConfirmLogout}
                disabled={isLoggingOut}
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
