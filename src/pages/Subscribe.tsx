// Окно «Вход и подписка».
// Кнопки на сайте ведут на /subscribe с backgroundLocation (subscribeFlow.buildSubscribeLink). Роутер сразу возвращает адрес
// страницы, с которой нажали, и кладёт в state метку subscribeModal: адрес и параметры страницы остаются как были,
// окно рисуется поверх неё, кнопка «Назад» его закрывает.
// Без метки /subscribe это отдельная страница (ссылки из писем и прямой переход).
import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import SubscribeFlow from "@/components/auth/SubscribeFlow";
import { isFlowPath, normalizeAppPath } from "@/lib/subscribeFlow.js";

function useReturnTo(fromState: unknown) {
  const location = useLocation();
  const candidate = normalizeAppPath(fromState) || normalizeAppPath(new URLSearchParams(location.search).get("returnTo"));
  return candidate && !isFlowPath(candidate) ? candidate : null;
}

export function SubscribeModalHost() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state || {}) as { subscribeModal?: { returnTo?: unknown } };
  const returnTo = useReturnTo(state.subscribeModal?.returnTo);

  const close = useCallback(() => {
    navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
  }, [location.hash, location.pathname, location.search, navigate]);

  return <SubscribeFlow variant="modal" returnTo={returnTo} onClose={close} />;
}

export default function SubscribePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state || {}) as { returnTo?: unknown };
  const returnTo = useReturnTo(state.returnTo);

  const close = useCallback(() => {
    navigate(returnTo || "/", { replace: true });
  }, [navigate, returnTo]);

  return <SubscribeFlow variant="page" returnTo={returnTo} onClose={close} />;
}
