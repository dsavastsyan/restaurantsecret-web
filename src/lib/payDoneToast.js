// Тост после возврата с оплаты по ссылке из письма (/pay/done). Отдельной страницы нет: человек попадает на сайт,
// а итог оплаты показывает уведомление. Тексты вычитал Codex.
// info: { date: «8 декабря», amount: «299 ₽» или '' } или null, если дату первого списания получить не удалось.
export function payDoneToastContent({ trial, info } = {}) {
  if (!trial) {
    // Возврат на /pay/done бывает и после отказа банка, поэтому успех не обещаем: платёж ещё подтверждает ЮKassa.
    return {
      variant: 'info',
      title: 'Проверяем оплату',
      message: 'Доступ откроется в приложении AnyEat, когда ЮKassa подтвердит платёж',
      cancel: false,
    }
  }
  const title = 'Пробный период начался'
  if (info?.date) {
    const first = info.amount ? `${info.date} спишется ${info.amount}.` : `Первое списание ${info.date}.`
    return {
      variant: 'success',
      title,
      message: `${first} До этой даты можно отменить автосписание. Доступ открыт в AnyEat`,
      cancel: true,
    }
  }
  return {
    variant: 'success',
    title,
    message: 'Отменить автосписание можно в личном кабинете. Доступ открыт в AnyEat',
    cancel: true,
  }
}
