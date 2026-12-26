import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";

import { useDishCardStore } from "@/store/dishCard";
import { useAuth } from "@/store/auth";
import { useSubscriptionStore } from "@/store/subscription";
import { useFavoritesStore } from "@/store/favorites";
import { openAnyEatLaunchModal } from "@/components/AnyEatLaunchModal";
import { useOpenSubscribeWindow } from "@/hooks/useOpenSubscribeWindow";
import { computeMacroGeometry, formatDishPriceRub, formatNumeric } from "@/lib/nutrition";
import { analytics } from "@/services/analytics";
import MacroRing from "@/components/MenuRedesign/MacroRing";
import { HeartIcon } from "@/components/MenuRedesign/icons";
import DishReportModal from "@/components/kbju/DishReportModal";
import kbjuCopy from "@/components/kbju/copy.ru.json";
import "@/pages/menu-redesign.css";

const root = typeof document !== "undefined" ? document.body : null;

export default function DishCardModal() {
  const navigate = useNavigate();
  const location = useLocation();
  const openSubscribeWindow = useOpenSubscribeWindow();
  const { isOpen, isLoading, isReadOnly, data, error, close } = useDishCardStore((s) => ({
    isOpen: s.isOpen,
    isLoading: s.isLoading,
    isReadOnly: s.isReadOnly,
    data: s.data,
    error: s.error,
    close: s.close,
  }));
  const accessToken = useAuth((state) => state.accessToken);
  const { hasActiveSub, hasSubscriptionHistory, fetchStatus } = useSubscriptionStore((state) => ({
    hasActiveSub: state.hasActiveSub,
    hasSubscriptionHistory: state.hasSubscriptionHistory,
    fetchStatus: state.fetchStatus,
  }));
  const { isFavorite, toggleFavorite } = useFavoritesStore((state) => ({
    isFavorite: state.isFavorite(Number(data?.id)),
    toggleFavorite: state.toggle,
  }));
  const hasDishAccess = isReadOnly || hasActiveSub || Boolean(data?.isFreeAccess);
  const subscriptionCtaText = hasSubscriptionHistory ? "Возобновить подписку" : "Попробовать бесплатно";

  const [isReportOpen, setIsReportOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) setIsReportOpen(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !root) return undefined;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isReadOnly) return;
    fetchStatus(accessToken);
    if (data) {
      analytics.track("dish_open", { dish_id: data.id, name: data.name, restaurant: data.restaurantSlug });
    }
  }, [accessToken, fetchStatus, isOpen, isReadOnly, data]);

  useEffect(() => {
    if (!isOpen || isReadOnly || !hasDishAccess || !data) return;
    analytics.reachGoal('dish_kbju_view');
  }, [isOpen, isReadOnly, hasDishAccess, data]);

  const handleSubscribeClick = () => {
    close();
    openSubscribeWindow();
  };

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly || !data) return;
    if (!accessToken) {
      close();
      navigate("/login", { state: { from: location.pathname + location.search } });
      return;
    }
    if (!isFavorite && !hasDishAccess) {
      close();
      navigate("/account/subscription", { state: { from: location.pathname + location.search } });
      return;
    }
    if (!isFavorite) {
      analytics.track("favorite_add", { type: "dish", dish_id: data.id, name: data.name });
    } else {
      analytics.track("favorite_remove", { type: "dish", dish_id: data.id, name: data.name });
    }
    await toggleFavorite(accessToken, Number(data.id), data.restaurantSlug);
  };

  const handleDiaryAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly || !data) return;
    close();
    openAnyEatLaunchModal('dish_card_modal');
  };

  if (!isOpen || !root) return null;

  const contentV2 = (
    <div className="rsm2-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="dish-card-title-v2" onClick={close}>
      <div className="rsm2-modal" onClick={(event) => event.stopPropagation()}>
        <div className="rsm2-modal__hero">
          <button className="rsm2-modal__close" type="button" aria-label="Закрыть" onClick={close}>
            ✕
          </button>
        </div>

        {isLoading && (
          <div className="dish-card__loading">
            <div className="dish-card__spinner" aria-hidden />
            <p>Загружаем карточку блюда…</p>
          </div>
        )}

        {!isLoading && error && (
          <div className="dish-card__error">
            <p>{error}</p>
            <button type="button" className="btn btn--primary" onClick={close}>
              Закрыть
            </button>
          </div>
        )}

        {!isLoading && data && (
          <DishModalBodyV2
            data={data}
            hasDishAccess={hasDishAccess}
            readOnly={isReadOnly}
            subscriptionCtaText={subscriptionCtaText}
            isFavorite={isFavorite}
            onSubscribeClick={handleSubscribeClick}
            onFavoriteClick={handleFavoriteClick}
            onDiaryAdd={handleDiaryAdd}
            onReport={() => {
              analytics.track("dish_feedback_opened", {
                dish_id: data?.id,
                restaurant_slug: data?.restaurantSlug,
              });
              setIsReportOpen(true);
            }}
          />
        )}
      </div>

      {!isReadOnly && isReportOpen && data && (
        <DishReportModal dish={data} onClose={() => setIsReportOpen(false)} />
      )}
    </div>
  );

  return createPortal(contentV2, root);
}

// Body of the redesigned full dish card (design_handoff_restaurant_menu,
// section 1d). Pure presentation — all data comes from the dishCard store via
// props, all mutations go back through the same handlers as the legacy card.
function DishModalBodyV2({
  data,
  hasDishAccess,
  readOnly,
  subscriptionCtaText,
  isFavorite,
  onSubscribeClick,
  onFavoriteClick,
  onDiaryAdd,
  onReport,
}: {
  data: any;
  hasDishAccess: boolean;
  readOnly: boolean;
  subscriptionCtaText: string;
  isFavorite: boolean;
  onSubscribeClick: () => void;
  onFavoriteClick: (e: React.MouseEvent) => void;
  onDiaryAdd: (e: React.MouseEvent) => void;
  onReport: () => void;
}) {
  const geometry = useMemo(
    () => computeMacroGeometry(data.proteins_g, data.fats_g, data.carbs_g),
    [data.proteins_g, data.fats_g, data.carbs_g],
  );
  const price = formatDishPriceRub({ price: data.price, priceFrom: data.priceFrom });
  // `portionLabel` is already derived in the dishCard store (falls back to
  // "1 порция" when the restaurant gave us no weight), so we only surface it
  // when it carries a real number.
  const portion = /\d/.test(String(data.portionLabel || '')) ? data.portionLabel : null;

  const macroRows = [
    { key: "proteins_g", label: "Белки", value: data.proteins_g, pct: geometry.proteinPct, dot: "var(--rsm2-protein)" },
    { key: "fats_g", label: "Жиры", value: data.fats_g, pct: geometry.fatPct, dot: "var(--rsm2-fat)" },
    { key: "carbs_g", label: "Углеводы", value: data.carbs_g, pct: geometry.carbPct, dot: "var(--rsm2-carb)" },
  ];

  return (
    <div className="rsm2-modal__body">
      <div>
        <div className="rsm2-modal__eyebrow">
          {[data.restaurantName || "Ресторан", portion].filter(Boolean).join(" · ")}
        </div>
        <div className="rsm2-modal__title-row">
          <h3 id="dish-card-title-v2" className="rsm2-modal__title">{data.name}</h3>
          {price && <span className="rsm2-modal__price">{price}</span>}
        </div>
      </div>

      {hasDishAccess ? (
        <div className="rsm2-modal__panel">
          <MacroRing geometry={geometry} kcal={data.kcal} size="modal" />
          <div className="rsm2-modal__macros">
            {macroRows.map((row) => (
              <div className="rsm2-modal__macro-row" key={row.key}>
                <span className="rsm2-modal__macro-dot" style={{ background: row.dot }} />
                <span className="rsm2-modal__macro-label">{row.label}</span>
                <span className="rsm2-modal__macro-value">{formatNumeric(row.value)} г</span>
                <span className="rsm2-modal__macro-bar" aria-hidden="true"><i style={{ width: `${row.pct}%`, background: row.dot }} /></span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rsm2-modal__paywall">
          <p className="rsm2-modal__paywall-text">Эта информация доступна только по подписке.</p>
          <button type="button" className="rsm2-paywall__cta" onClick={onSubscribeClick}>
            {subscriptionCtaText}
          </button>
        </div>
      )}

      <div className="rsm2-modal__comp-block">
        <h4 className="rsm2-modal__comp-title">Состав</h4>
        <p className="rsm2-modal__composition">
          {hasDishAccess
            ? data.composition_text || "Ресторан не поделился данными о составе"
            : "Состав доступен по подписке."}
          {hasDishAccess && data.compositionSource === "plain_menu" && data.composition_text && (
            <span className="rsm2-modal__composition-src">по меню ресторана</span>
          )}
        </p>
      </div>

      {readOnly ? (
        <div className="rsm2-modal__actions">
          <span className="rsm2-modal__meta">Предпросмотр карточки блюда</span>
        </div>
      ) : (
        <div className="rsm2-modal__actions">
          <button type="button" className="rsm2-modal__cta" onClick={onDiaryAdd}>
            <span aria-hidden="true">+</span>
            <span>В дневник</span>
          </button>
          <button
            type="button"
            className="rsm2-modal__fav"
            onClick={onFavoriteClick}
            aria-label={isFavorite ? "Удалить из избранного" : "Добавить в избранное"}
          >
            <HeartIcon filled={isFavorite} size={22} />
          </button>
          {data.menuCapturedAtLabel && (
            <span className="rsm2-modal__meta"><span className="rsm2-src-badge">✓ от ресторана</span>проверено {data.menuCapturedAtLabel}</span>
          )}
        </div>
      )}

      {!readOnly && (
        <div className="rsm2-modal__footer-note">
          <button type="button" className="rsm2-modal__outdated" onClick={onReport}>
            {kbjuCopy.dish_link}
          </button>
        </div>
      )}
    </div>
  );
}
