import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost, apiDelete, isUnauthorizedError } from "@/lib/api";
import { useAuth } from "@/store/auth";
import ServiceUnavailable from "@/components/ServiceUnavailable.jsx";
import { isServiceUnavailableError } from "@/lib/serviceUnavailable.js";
import { addCardHint, cardRemovedNotice, deleteCardDialog, replacedCardId } from "@/lib/paymentMethodsCopy.js";

type PaymentMethod = {
    id: number;
    yk_id: string;
    status: string;
    title: string | null;
    card_last4: string | null;
    expiry_month: string | null;
    expiry_year: string | null;
    card_type: string | null;
    issuer_name: string | null;
    is_default: boolean;
    used_for_autopay?: boolean;
};

type Autopay = { state: "on" | "off_with_access" | "none"; access_until: string | null };

// Какую карту человек меняет: переживает уход на страницу ЮKassa и возврат.
const REPLACE_CARD_KEY = "rs_replace_card_id";

export default function PaymentMethods() {
    const { accessToken, logout } = useAuth((state) => ({
        accessToken: state.accessToken,
        logout: state.logout,
    }));

    const [methods, setMethods] = useState<PaymentMethod[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [serviceError, setServiceError] = useState<unknown>(null);
    const [attaching, setAttaching] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState<number | null>(null);
    const [autopay, setAutopay] = useState<Autopay | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    // Polling state
    const [pollCount, setPollCount] = useState(0);
    const serviceRetryRef = useRef<(() => void) | null>(null);
    const replaceRef = useRef<number | null>(null);

    const fetchMethods = useCallback(async (isPolling = false) => {
        if (!accessToken) return;
        try {
            // Use cache-busting during polling or if we just returned from redirect
            const timestamp = Date.now();
            const url = `/api/payment-methods?t=${timestamp}`;
            const res = await apiGet<{ items: PaymentMethod[]; autopay?: Autopay }>(url, accessToken);
            if (res && Array.isArray(res.items)) {
                setMethods(res.items);
                setAutopay(res.autopay ?? null);

                const replacedId = replacedCardId(res.items, replaceRef.current);
                if (replacedId) {
                    replaceRef.current = null;
                    await apiDelete(`/api/payment-methods/${replacedId}`, accessToken);
                    setMethods(res.items.filter(m => m.id !== replacedId));
                    setNotice("Карта заменена");
                }

                // If we were polling and now have an 'active' card or no more 'pending' cards, we can stop
                const hasPending = res.items.some(m => m.status === 'pending');
                if (!hasPending && isPolling && !replaceRef.current) {
                    setPollCount(0);
                }
            }
        } catch (err) {
            if (isUnauthorizedError(err)) {
                // apiGet should handle refresh, if it still throws 401, refresh failed
                logout();
            } else {
                console.error("Failed to fetch payment methods", err);
                if (isServiceUnavailableError(err)) {
                    setServiceError(err);
                    serviceRetryRef.current = () => { void fetchMethods(); };
                }
                setError("Не удалось загрузить карты.");
            }
        } finally {
            setLoading(false);
        }
    }, [accessToken, logout]);

    // Initial load
    useEffect(() => {
        fetchMethods();
    }, [fetchMethods]);

    // Polling effect after adding a card
    useEffect(() => {
        if (pollCount > 0) {
            const timer = setTimeout(() => {
                fetchMethods(true).then(() => {
                    setPollCount(prev => Math.max(0, prev - 1));
                });
            }, 3000); // 3 seconds interval
            return () => clearTimeout(timer);
        }
    }, [pollCount, fetchMethods]);

    // Start polling if we just returned from YooKassa (checking URL)
    useEffect(() => {
        if (window.location.pathname.includes('/return')) {
            replaceRef.current = Number(window.sessionStorage.getItem(REPLACE_CARD_KEY)) || null;
            window.sessionStorage.removeItem(REPLACE_CARD_KEY);
            setPollCount(5); // Poll up to 5 times (15 seconds)
            // Clean up URL without reload
            window.history.replaceState({}, document.title, window.location.pathname.replace('/return', ''));
        }
    }, []);

    const handleAddCard = async (replaceId: number | null = null) => {
        if (!accessToken || attaching) return;
        if (replaceId) window.sessionStorage.setItem(REPLACE_CARD_KEY, String(replaceId));
        else window.sessionStorage.removeItem(REPLACE_CARD_KEY);
        setAttaching(true);
        setError(null);
        setServiceError(null);
        try {
            const returnUrl = window.location.origin + window.location.pathname + "/return";
            const res = await apiPost<{ confirmation_url?: string }>("/api/payment-methods/attach", { return_url: returnUrl }, accessToken);
            if (res?.confirmation_url) {
                window.location.href = res.confirmation_url;
            } else {
                setError("Не удалось начать привязку карты.");
            }
        } catch (err) {
            console.error("Attach error", err);
            if (isServiceUnavailableError(err)) {
                setServiceError(err);
                serviceRetryRef.current = () => { void handleAddCard(replaceId); };
            }
            setError("Ошибка при создании привязки.");
        } finally {
            setAttaching(false);
        }
    };

    const confirmDelete = async () => {
        if (!showDeleteModal || !accessToken) return;
        const id = showDeleteModal;
        setDeletingId(id);
        setNotice(null);
        try {
            const res = await apiDelete<{ autopay_canceled?: boolean; access_until?: string | null }>(`/api/payment-methods/${id}`, accessToken);
            setMethods(prev => prev.filter(m => m.id !== id));
            setShowDeleteModal(null);
            setNotice(cardRemovedNotice(res));
            void fetchMethods();
        } catch (err) {
            console.error("Delete error", err);
            if (isServiceUnavailableError(err)) {
                setServiceError(err);
                serviceRetryRef.current = () => { void confirmDelete(); };
            }
            alert("Не удалось удалить карту.");
        } finally {
            setDeletingId(null);
        }
    };

    const dialog = deleteCardDialog(methods.find(m => m.id === showDeleteModal), autopay);
    const hint = addCardHint(autopay);

    return (
        <section className="account-panel-v2 account-payment-panel" aria-labelledby="payment-methods-heading">
            <header className="account-panel-v2__header">
                <h2 id="payment-methods-heading" className="account-panel-v2__title">
                    Способы оплаты
                </h2>
                <button
                    className="account-button account-button--primary account-payment-panel__add-btn"
                    onClick={() => void handleAddCard()}
                    disabled={attaching || loading}
                >
                    {attaching ? "..." : "+ Добавить карту"}
                </button>
            </header>

            {notice ? (
                <p className="account-payment-panel__notice" role="status">{notice}</p>
            ) : hint && (
                <p className="account-payment-panel__hint">{hint}</p>
            )}

            {serviceError ? (
                <ServiceUnavailable
                    onRetry={() => {
                        const retry = serviceRetryRef.current;
                        setServiceError(null);
                        retry?.();
                    }}
                />
            ) : error && (
                <div className="account-subscription-v2__error-box account-payment-panel__error">
                    <p>{error}</p>
                </div>
            )}

            {loading && methods.length === 0 ? (
                <div className="account-skeleton account-payment-panel__skeleton">
                    <div className="account-skeleton__line" />
                    <div className="account-skeleton__line" />
                </div>
            ) : (
                <div className="payment-methods-list">
                    {methods.length === 0 ? (
                        <p className="payment-methods-empty">Нет привязанных карт.</p>
                    ) : (
                        methods.map(method => (
                            <div key={method.id} className="payment-method-card">
                                <div className="payment-method-card__icon">
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                                        <line x1="1" y1="10" x2="23" y2="10" />
                                    </svg>
                                </div>
                                <div className="payment-method-card__info">
                                    <div className="payment-method-card__title">
                                        {method.title || `Карта •••• ${method.card_last4 || "????"}`}
                                    </div>
                                    <div className="payment-method-card__meta">
                                        {method.expiry_month}/{method.expiry_year} &bull; {method.card_type}
                                        {method.status === 'pending' && <span className="payment-method-card__pending-label">(Проверяется...)</span>}
                                    </div>
                                </div>
                                <button
                                    className="payment-method-card__delete"
                                    onClick={() => setShowDeleteModal(method.id)}
                                    disabled={deletingId === method.id}
                                    title="Удалить карту"
                                >
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="3 6 5 6 21 6"></polyline>
                                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                    </svg>
                                </button>
                            </div>
                        ))
                    )}
                </div>
            )}

            {showDeleteModal && (
                <div className="logout-modal" role="dialog" aria-modal="true" aria-labelledby="card-dialog-title">
                    <div className="logout-modal__dialog card-dialog">
                        <button
                            type="button"
                            className="card-dialog__close"
                            aria-label="Закрыть"
                            onClick={() => setShowDeleteModal(null)}
                            disabled={Boolean(deletingId) || attaching}
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                <path d="M6 6l12 12M18 6L6 18" />
                            </svg>
                        </button>
                        <h3 className="logout-modal__title card-dialog__title" id="card-dialog-title">{dialog.title}</h3>
                        <p className="logout-modal__description">{dialog.text}</p>
                        <div className="logout-modal__actions card-dialog__actions">
                            <button
                                type="button"
                                className={`account-button ${dialog.replace ? "account-button--outline" : "account-button--danger"}`}
                                onClick={confirmDelete}
                                disabled={Boolean(deletingId) || attaching}
                            >
                                {deletingId ? "..." : dialog.confirm}
                            </button>
                            {dialog.replace && (
                                <button
                                    type="button"
                                    className="account-button account-button--primary"
                                    onClick={async () => {
                                        await handleAddCard(showDeleteModal);
                                        setShowDeleteModal(null);
                                    }}
                                    disabled={Boolean(deletingId) || attaching}
                                >
                                    {attaching ? "..." : dialog.replace}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
