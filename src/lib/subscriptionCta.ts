import { buildSubscribeLink } from "./subscribeFlow.js";

export const SUBSCRIPTION_CHECKOUT_PATH = "/account/subscription";
export const SUBSCRIPTION_RETURN_TO_KEY = "rs_subscription_return_to";

const normalizeSourcePath = (sourcePath?: string) => {
  if (!sourcePath || !sourcePath.startsWith("/") || sourcePath.startsWith("//")) return undefined;
  return sourcePath;
};

export function rememberSubscriptionReturnTo(sourcePath?: string) {
  const returnTo = normalizeSourcePath(sourcePath);
  if (!returnTo || typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(SUBSCRIPTION_RETURN_TO_KEY, returnTo);
  } catch {
    // Ignore restricted storage contexts; the checkout flow still works.
  }
}

export function readSubscriptionReturnTo() {
  if (typeof window === "undefined") return undefined;

  try {
    return normalizeSourcePath(window.sessionStorage.getItem(SUBSCRIPTION_RETURN_TO_KEY) || undefined);
  } catch {
    return undefined;
  }
}

export function forgetSubscriptionReturnTo() {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.removeItem(SUBSCRIPTION_RETURN_TO_KEY);
  } catch {
    // Ignore restricted storage contexts.
  }
}

// Все кнопки «Попробовать бесплатно» ведут сюда. Окно «Вход и подписка» открывается поверх текущей страницы
// (маршрут /subscribe с backgroundLocation), человек не теряет страницу, с которой пришёл.
// accessToken больше не нужен: окно само понимает, вошёл ли человек и есть ли подписка. Параметр оставлен для вызовов.
export function getSubscriptionCheckoutLink(_accessToken?: string | null, sourcePath?: string) {
  return buildSubscribeLink(sourcePath);
}
