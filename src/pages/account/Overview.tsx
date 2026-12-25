// Главный экран личного кабинета (макеты 25.12.2026): подписка одной карточкой и приглашение в приложение.
// Всё умещается в один экран; остального (дневник, цели, избранное, профиль) на сайте больше нет.
import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import type { AccountOutletContext } from "./Layout";
import { apiGet } from "@/lib/api";
import { analytics } from "@/services/analytics";
import { cabinetCard } from "@/lib/cabinetCard.js";
import { trialDaysLabel } from "@/lib/subscriptionPrices";
import { useSubscriptionPrices } from "@/hooks/useSubscriptionPrices";
import { APP_SCREENS, APP_STORE_URL, ANDROID_APK_URL } from "./appScreens";

const SECONDS_PER_SCREEN = 3;
// Номер картинки в public/cabinet и подпись. Экрана дневника в слайд-шоу нет, в списке при отмене он остаётся.
const SLIDES = APP_SCREENS.map((caption, index) => ({ caption, image: index + 1 })).filter((slide) => slide.image !== 5);

export default function AccountOverview() {
  const { token } = useOutletContext<AccountOutletContext>();
  const prices = useSubscriptionPrices();
  const [status, setStatus] = useState<Record<string, unknown> | null | undefined>(undefined);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiGet<Record<string, unknown>>("/api/subscriptions/status", token)
      .then((data) => !cancelled && setStatus(data))
      // 404 значит «подписки не было», любая другая ошибка показывается на карточке
      .catch((err) => !cancelled && setStatus(err?.status === 404 ? { status: "none" } : null));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const card = status === undefined ? null : cabinetCard(status, { trialLabel: trialDaysLabel(prices) });
  const isActive = card?.tone === "active";
  const trackStore = (store: string) => analytics.track("cabinet_app_click", { store });

  return (
    <main className="cab-home">
      {card ? (
        <Link
          to="/account/subscription"
          className={`cab-card cab-card--${card.tone}`}
          onClick={() => analytics.track("cabinet_subscription_click", { state: card.tone })}
        >
          <span className="cab-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />
            </svg>
          </span>
          <span className="cab-card__copy">
            <span className="cab-card__title">{card.title}</span>
            <span className="cab-card__note">{card.note}</span>
          </span>
          <span className="cab-card__arrow" aria-hidden="true">›</span>
        </Link>
      ) : (
        <div className="cab-card cab-card--off cab-card--loading" aria-hidden="true" />
      )}

      <div className="cab-hero">
        <h1 className="cab-hero__title">
          Всё самое интересное <span>в приложении</span>
        </h1>
        <p className="cab-hero__text">
          Дневник, сканер, ввод по фразе, рацион и меню ресторанов в телефоне.{" "}
          {isActive
            ? "Подписка уже ваша: войдите с той же почтой"
            : "Скачайте и начните вести дневник уже сегодня"}
        </p>

        <div className="cab-phone">
          <div className="cab-phone__screens">
            {SLIDES.map(({ caption, image }, index) => (
              <img
                key={caption}
                className="cab-phone__screen"
                style={{ animationDelay: `${index * SECONDS_PER_SCREEN - 0.5}s` }}
                src={`/cabinet/screen-${image}.webp`}
                alt={caption}
                width={557}
                height={1056}
              />
            ))}
          </div>
          <div className="cab-phone__captions" aria-hidden="true">
            {SLIDES.map(({ caption }, index) => (
              <div key={caption} style={{ animationDelay: `${index * SECONDS_PER_SCREEN - 0.5}s` }}>
                {caption}
              </div>
            ))}
          </div>
        </div>

        <div className="cab-hero__stores">
          <a className="cab-button cab-button--primary" href={APP_STORE_URL} onClick={() => trackStore("app_store")}>
            Загрузить в App Store
          </a>
          <a className="cab-button" href={ANDROID_APK_URL} onClick={() => trackStore("android")}>
            Скачать для Android
          </a>
        </div>

        <div className="cab-hero__qr">
          <img src="/cabinet/qr.svg" alt="QR-код со ссылкой на приложение" width={104} height={104} />
          <span>Наведите камеру телефона, чтобы скачать</span>
        </div>
      </div>
    </main>
  );
}
