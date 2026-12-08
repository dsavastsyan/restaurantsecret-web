import { toast, type ToastAction } from "@/lib/toast";

type SubscriptionFeedbackHandlers = {
  onContinue?: () => void;
};

export function showSubscriptionSuccess({ onContinue }: SubscriptionFeedbackHandlers = {}) {
  const action: ToastAction = {
    label: "Продолжить просмотр",
    onClick: () => onContinue?.(),
  };

  toast.success("Доступны все возможности сервиса", {
    title: "Готово — премиум-доступ открыт",
    icon: "party",
    actions: [action],
    duration: 8000,
  });
}

// Пробный с картой: сразу после оплаты говорим, когда и сколько спишется, и даём отменить автосписание.
export function showTrialStarted({
  date,
  amount,
  onCancel,
  onContinue,
}: {
  date: string;
  amount?: string;
  onCancel: () => void;
  onContinue?: () => void;
}) {
  const actions: ToastAction[] = [{ label: "Отменить автосписание", onClick: onCancel }];
  if (onContinue) actions.push({ label: "Продолжить просмотр", onClick: onContinue });
  toast.success(
    amount
      ? `Первое списание — ${date}, сумма — ${amount}. Его можно отменить до этой даты`
      : `Первое списание — ${date}. Его можно отменить до этой даты`,
    {
      title: "Бесплатный пробный период начался",
      icon: "party",
      actions,
      duration: 15000,
    },
  );
}

export function showSubscriptionPending(onCheck: () => void) {
  toast.info("Обычно это занимает несколько секунд\nДоступ откроется автоматически", {
    title: "Платёж получен — проверяем доступ",
    icon: "spinner",
    actions: [
      {
        label: "Проверить сейчас",
        onClick: onCheck,
      },
    ],
    duration: 12000,
  });
}

export function showTrialDeclined(onRetry: () => void) {
  toast.error("Оплата не прошла. Деньги не списаны. Попробуйте ещё раз или выберите другой способ оплаты", {
    title: "Не удалось начать пробный период",
    icon: "error",
    actions: [{ label: "Попробовать ещё раз", onClick: onRetry }],
    duration: 15000,
  });
}

export function showSubscriptionError(onCheck: () => void, onRetry: () => void) {
  toast.error("Проверьте статус или попробуйте ещё раз", {
    title: "Не удалось подтвердить подписку",
    icon: "error",
    actions: [
      {
        label: "Проверить статус",
        onClick: onCheck,
      },
      {
        label: "Попробовать ещё раз",
        onClick: onRetry,
      },
    ],
    duration: 12000,
  });
}
