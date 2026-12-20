import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PD_API_BASE } from '@/config/api'
import { useAuth } from '@/store/auth'
import { useMeta } from '@/lib/useMeta'
import './Gift.css'

const titles = { base: 'Вам подарили AnyEat', birthday: 'С днём рождения', new_year: 'С Новым годом' }
const orderKey = (id) => `anyeat-gift-buyer:${id}`
const codeKey = 'anyeat-gift-redeem-code'
const api = async (path, options = {}) => {
  const response = await fetch(`${PD_API_BASE}/api${path}`, options)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || 'request_failed')
  return body
}
const escapeXml = (value) => String(value || '').replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch])
const readableError = (error) => ({
  already_redeemed: 'Этот код уже активирован.',
  gift_unavailable: 'Код недоступен. Проверьте его или обратитесь в поддержку.',
  apple_subscription_active: 'У вас действует подписка App Store. Чтобы не было двойных списаний, обратитесь в поддержку перед активацией подарка.',
  rate_limited: 'Слишком много попыток. Попробуйте позже.',
  payment_unavailable: 'Оплата сейчас недоступна. Попробуйте ещё раз позже.',
})[error?.message] || 'Не удалось выполнить действие. Попробуйте ещё раз.'

function Card({ title, recipient, sender, months, code, occasion }) {
  return <div className={`gift-card gift-card--${occasion}`}>
    <strong className="gift-card__brand">AnyEat</strong><span className="gift-card__spark" aria-hidden="true">{occasion === 'new_year' ? '❄' : '✦'}</span>
    <div><div className="gift-card__title">{title}</div><div className="gift-card__names">{recipient} от {sender} · подписка на {months === 12 ? '1 год' : '6 месяцев'}</div></div>
    <div className="gift-card__code"><span>Код</span><b>{code || 'GIFT-••••-••••-••••-••••'}</b></div>
  </div>
}

export default function Gift() {
  useMeta({ title: 'Подписка AnyEat в подарок', description: 'Подарите подписку AnyEat и получите открытку с кодом сразу после оплаты.', canonical: 'https://restaurantsecret.ru/gift/' })
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = useAuth((state) => state.accessToken)
  const [form, setForm] = useState({ buyer_email: '', recipient_name: '', sender_name: '', occasion: new Date().getMonth() === 11 ? 'new_year' : 'base', custom_title: '', term_months: 12 })
  const [order, setOrder] = useState(null)
  const [code, setCode] = useState(() => window.location.hash.slice(1) || sessionStorage.getItem(codeKey) || '')
  const [info, setInfo] = useState(null)
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const orderId = params.get('order')
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }))

  useEffect(() => {
    if (!orderId) return
    const buyerToken = sessionStorage.getItem(orderKey(orderId))
    if (!buyerToken) return
    let live = true
    const poll = async () => {
      try {
        const result = await api(`/gifts/orders/${encodeURIComponent(orderId)}`, { headers: { 'x-gift-buyer-token': buyerToken } })
        if (live) setOrder(result)
        if (live && result.status === 'pending') setTimeout(poll, 2500)
      } catch { if (live) setError('Не удалось проверить оплату. Откройте ссылку из письма после оплаты.') }
    }
    poll()
    return () => { live = false }
  }, [orderId])

  useEffect(() => {
    if (code) sessionStorage.setItem(codeKey, code)
    if (!code || !token) return
    api(`/gifts/code/${encodeURIComponent(code)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(setInfo).catch((e) => setError(readableError(e)))
  }, [code, token])

  const buy = async (event) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const result = await api('/gifts/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      sessionStorage.setItem(orderKey(result.id), result.buyer_token)
      window.location.assign(result.confirmation_url)
    } catch (e) { setError(readableError(e)); setBusy(false) }
  }
  const redeem = async () => {
    if (!token) { sessionStorage.setItem(codeKey, code); navigate('/login', { state: { from: '/gift' } }); return }
    setError(''); setBusy(true)
    try {
      const result = await api('/gifts/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ code }) })
      setDone(result); sessionStorage.removeItem(codeKey); window.history.replaceState({}, '', '/gift')
    } catch (e) { setError(readableError(e)) } finally { setBusy(false) }
  }
  const saveCard = () => {
    if (!order?.code) return
    const title = escapeXml(order.title), names = escapeXml(`${order.recipient_name} от ${order.sender_name} · подписка на ${order.term_months === 12 ? '1 год' : '6 месяцев'}`), value = escapeXml(order.code)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><defs><linearGradient id="g"><stop stop-color="#fe6258"/><stop offset="1" stop-color="#ff8121"/></linearGradient></defs><rect width="960" height="600" rx="40" fill="url(#g)"/><text x="55" y="100" fill="white" font-family="Arial" font-size="50" font-weight="bold">AnyEat</text><text x="55" y="275" fill="white" font-family="Georgia" font-size="64">${title}</text><text x="55" y="330" fill="white" font-family="Arial" font-size="30">${names}</text><rect x="55" y="435" width="850" height="100" rx="20" fill="#ffffff" fill-opacity=".2"/><text x="85" y="500" fill="white" font-family="Arial" font-size="30">Код</text><text x="270" y="500" fill="white" font-family="monospace" font-size="36" font-weight="bold">${value}</text></svg>`
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const link = document.createElement('a'); link.href = url; link.download = 'anyeat-podarok.svg'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const title = form.occasion === 'custom' ? form.custom_title || 'Ваше поздравление' : titles[form.occasion]
  return <main className="gift-page"><div className="gift-panel">
    <Link className="gift-close" to="/tariffs" aria-label="Закрыть">×</Link>
    {done ? <div className="gift-center"><div className="gift-ok">✓</div><h1>Подарок активирован</h1><p>Подписка действует до {new Date(done.expires_at).toLocaleDateString('ru-RU')}. Войдите в приложение с той же почтой.</p><a className="gift-button" href="https://anyeat.ru/">Скачать приложение</a><Link className="gift-button gift-button--secondary" to="/account/subscription">Открыть на сайте</Link></div>
    : order?.status === 'paid' || order?.status === 'redeemed' ? <div className="gift-center"><div className="gift-ok">✓</div><h1>Подарок готов</h1><p>Перешлите открытку или ссылку тому, кому дарите</p><Card title={order.title} recipient={order.recipient_name} sender={order.sender_name} months={order.term_months} code={order.code} occasion={order.occasion}/><button className="gift-button" onClick={() => navigator.clipboard.writeText(order.link)}>Скопировать ссылку для получателя</button><button className="gift-button gift-button--secondary" onClick={saveCard}>Сохранить открытку</button><p className="gift-fine">Копия и чек отправлены на вашу почту.<br/>Активировать код можно до {new Date(order.activate_before).toLocaleDateString('ru-RU')}.</p></div>
    : orderId ? <div className="gift-center"><h1>{order?.status === 'canceled' ? 'Оплата не состоялась' : 'Проверяем оплату'}</h1><p>{order?.status === 'canceled' ? 'Подарок не оплачен. Вы можете начать оформление заново.' : 'Открытка появится здесь после подтверждения платежа и придёт вам на почту.'}</p>{order?.status === 'canceled' && <Link className="gift-button" to="/gift">Попробовать ещё раз</Link>}</div>
    : code ? <div className="gift-center"><h1>Вам подарили AnyEat</h1><p>Войдите по почте, затем активируйте подарок. Карта не нужна, списаний не будет.</p><div className="gift-code-input">{code}</div>{info?.status === 'redeemed' ? <p>Этот код уже активирован. Войдите с почтой, на которую его активировали.</p> : info?.apple_subscription ? <p>У вас есть подписка App Store. <Link to="/support">Напишите в поддержку</Link> перед активацией подарка.</p> : <button className="gift-button" disabled={busy} onClick={redeem}>{token ? 'Активировать подарок' : 'Войти по почте'}</button>}</div>
    : <><h1>Подарите AnyEat</h1><p className="gift-subtitle">Тому, кто осознанно следит за своим питанием</p><Card title={title} recipient={form.recipient_name || 'Близкому'} sender={form.sender_name || 'Вас'} months={form.term_months} occasion={form.occasion}/>
    <form onSubmit={buy}><label className="gift-label">Повод для открытки</label><div className="gift-occasions">{[['base','Без повода'],['birthday','День рождения'],['new_year','Новый год'],['custom','Свой повод']].map(([value,label]) => <button key={value} type="button" className={form.occasion === value ? 'selected' : ''} onClick={() => update('occasion',value)}>{label}</button>)}</div>
    {form.occasion === 'custom' && <label className="gift-label">Ваш текст на открытке<input maxLength={40} required value={form.custom_title} onChange={(e) => update('custom_title',e.target.value)}/></label>}
    <div className="gift-two"><label className="gift-label">Кому<input maxLength={20} required value={form.recipient_name} onChange={(e) => update('recipient_name',e.target.value)}/></label><label className="gift-label">От кого<input maxLength={20} required value={form.sender_name} onChange={(e) => update('sender_name',e.target.value)}/></label></div>
    <label className="gift-label">Срок</label><div className="gift-plans">{[[12,'Год','1 490 ₽'],[6,'6 месяцев','999 ₽']].map(([value,label,price]) => <button key={value} type="button" className={form.term_months === value ? 'selected' : ''} onClick={() => update('term_months',value)}><strong>{label}</strong>{price}</button>)}</div>
    <label className="gift-label">Ваша почта: пришлём открытку и чек<input type="email" required value={form.buyer_email} onChange={(e) => update('buyer_email',e.target.value)}/></label>
    <button className="gift-button" type="submit" disabled={busy}>Оплатить {form.term_months === 12 ? '1 490 ₽' : '999 ₽'}</button><p className="gift-fine">Один платёж через ЮKassa, без автопродления.<br/>Нажимая «Оплатить», вы принимаете <Link to="/legal">оферту</Link>.</p></form></>}
    {error && <p className="gift-error" role="alert">{error} <Link to="/support">Поддержка</Link></p>}
  </div></main>
}
