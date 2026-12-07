import { analytics } from "@/services/analytics";

// Откуда человек пришёл на сайт: метки utm первого захода и внешний сайт-источник.
// Уходит вместе с созданием платежа, чтобы считать оплаты по каналам.
export function paymentAttribution() {
  try {
    const a = analytics.getInitialAttribution() || {};
    const data = {
      utm_source: a.utm_source || undefined,
      utm_medium: a.utm_medium || undefined,
      utm_campaign: a.utm_campaign || undefined,
      referrer: a.referrer || undefined,
    };
    return Object.values(data).some(Boolean) ? data : undefined;
  } catch {
    return undefined;
  }
}
