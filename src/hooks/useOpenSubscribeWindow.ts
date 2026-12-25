import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getSubscriptionCheckoutLink } from "@/lib/subscriptionCta";

// Кнопка «Попробовать бесплатно» / «Возобновить подписку» у закрытого блюда: окно «Вход и подписка»
// поверх текущей страницы, одинаково для гостя и вошедшего. На /login эти кнопки не ведут.
export function useOpenSubscribeWindow() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    const link = getSubscriptionCheckoutLink(null, location.pathname + location.search);
    navigate(link.to, { state: link.state });
  }, [location.pathname, location.search, navigate]);
}
