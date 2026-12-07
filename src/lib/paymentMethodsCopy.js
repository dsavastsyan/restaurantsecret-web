// Тексты страницы «Способы оплаты»: что станет с подпиской при удалении и добавлении карты.
// autopay = { state: 'on' | 'off_with_access' | 'none', access_until } из GET /api/payment-methods;
// без этих полей (старый сервер) остаются прежние тексты.

export function formatCardDate(value) {
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function deleteCardDialog(card, autopay) {
  if (card?.used_for_autopay) {
    const until = formatCardDate(autopay?.access_until)
    return {
      title: 'Удалить карту и отключить автопродление?',
      text: until
        ? `С этой карты оплачивается подписка. После удаления карты автопродление отключится, но доступ сохранится до ${until}`
        : 'Эта карта используется для оплаты подписки. После её удаления автопродление отключится и новых списаний не будет',
      confirm: 'Удалить',
      replace: 'Заменить карту',
    }
  }
  return {
    title: 'Удалить карту?',
    text: autopay?.state === 'on'
      ? 'Удалится только эта карта. Подписка останется без изменений'
      : 'Карта будет удалена из списка. Вы не сможете использовать её для автопродления подписки.',
    confirm: 'Удалить',
    replace: null,
  }
}

export function addCardHint(autopay) {
  if (autopay?.state === 'on') return 'После добавления новой карты подписка будет оплачиваться с неё'
  if (autopay?.state === 'off_with_access') return 'После добавления карты автопродление снова включится'
  return null
}

export function cardRemovedNotice(result) {
  if (!result?.autopay_canceled) return null
  const until = formatCardDate(result.access_until)
  // Доступ, срок которого уже вышел (оплата не прошла), не обещаем.
  return until && new Date(result.access_until) > new Date()
    ? `Карта удалена. Автопродление отключено, доступ сохранится до ${until}`
    : 'Карта удалена. Автопродление отключено'
}

// «Заменить карту»: старую убираем только когда подписка уже перешла на другую.
// Если привязка не удалась, старая остаётся картой подписки и автопродление не отключается.
// id в базе bigint и приходит строкой, а из sessionStorage мы его тоже читаем строкой:
// сравниваем как строки и возвращаем id в том виде, в каком его отдал сервер.
export function replacedCardId(methods, oldId) {
  if (!oldId) return null
  const isOld = (method) => String(method.id) === String(oldId)
  const old = methods.find(isOld)
  const moved = methods.some((method) => !isOld(method) && method.used_for_autopay)
  return old && !old.used_for_autopay && moved ? old.id : null
}
