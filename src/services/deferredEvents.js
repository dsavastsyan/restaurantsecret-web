// Показы баннера и окна AnyEat случаются раньше, чем человек ответил про cookie.
// Такие события запоминаем: «принять» — отправляем, отказ — стираем.
export function createDeferredTracker({ analytics, target }) {
  let waiting = []
  const flush = () => {
    const status = analytics.getConsentStatus()
    if (status === 'unset') return
    const queued = waiting
    waiting = []
    if (status === 'granted') queued.forEach(([name, props]) => analytics.track(name, props))
  }
  target?.addEventListener('rs-consent-update', flush)
  return function track(name, props) {
    if (analytics.getConsentStatus() === 'unset') {
      waiting.push([name, props])
      return
    }
    analytics.track(name, props)
  }
}
