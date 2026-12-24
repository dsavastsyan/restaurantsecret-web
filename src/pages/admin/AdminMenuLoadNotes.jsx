import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Search } from 'lucide-react'
import { adminMenuRevisionsApi } from '@/api/adminMenuRevisions'
import { formatHealthDate } from './adminMenuHealth'
import { matchesQuery } from './adminRestaurants'

const PAGE_SIZE = 60
const KIND_LABELS = { kbju: 'КБЖУ-меню', plain: 'Обычное меню' }

const noteKey = (item) => (item.kind === 'kbju' ? `kbju:${item.id}` : `plain:${item.slug}:${item.menu_key}`)
const noteTarget = (item) => (item.kind === 'kbju'
  ? { kind: item.kind, id: item.id }
  : { kind: item.kind, slug: item.slug, menu_key: item.menu_key })

function CommentCell({ item, onSaved }) {
  const [draft, setDraft] = useState(item.comment || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const changed = draft.trim() !== (item.comment || '')

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const data = await adminMenuRevisionsApi.saveMenuLoadComment({ ...noteTarget(item), comment: draft })
      setDraft(data.comment || '')
      onSaved(noteKey(item), { comment: data.comment, comment_at: data.comment_at })
    } catch {
      setError('Не удалось сохранить комментарий')
    } finally {
      setSaving(false)
    }
  }

  return (
    <td data-label="Комментарий">
      <form className="admin-load-notes__comment" onSubmit={save}>
        <textarea aria-label={`Комментарий: ${item.name}`} rows="2" maxLength={1000} value={draft} onChange={(event) => setDraft(event.target.value)} disabled={saving} />
        {changed && <button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>}
        {!changed && item.comment_at && <small>Записан {formatHealthDate(item.comment_at)}</small>}
        {error && <small role="alert">{error}</small>}
      </form>
    </td>
  )
}

export default function AdminMenuLoadNotes() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [city, setCity] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    adminMenuRevisionsApi.menuLoadNotes()
      .then((data) => active && setItems(data.items || []))
      .catch((requestError) => active && setError(requestError.message || 'Не удалось загрузить список'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  const cities = useMemo(() => [...new Set(items.flatMap((item) => item.cities))].sort((left, right) => left.localeCompare(right, 'ru')), [items])
  const visible = useMemo(() => items.filter((item) => (!kind || item.kind === kind)
    && (!city || item.cities.includes(city))
    && matchesQuery({ name: item.name, slug: `${item.reason || ''} ${item.comment || ''} ${item.url || ''}`, cities: item.cities }, query)),
  [items, kind, city, query])

  useEffect(() => setPage(1), [query, kind, city])

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const update = (key, patch) => setItems((current) => current.map((item) => (noteKey(item) === key ? { ...item, ...patch } : item)))

  return (
    <section className="admin-crm">
      <div className="admin-menu__title admin-crm__title">
        <div><span>Качество данных</span><h1>Не загружено с сайтов</h1><p>Меню, которые нашли на сайте и не загрузили или загрузили не целиком: причина и ваш комментарий</p></div>
        <div><strong>{loading ? '…' : visible.length}</strong></div>
      </div>
      <div className="admin-crm__filters">
        <label className="admin-crm__search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название, город или причина" /></label>
        <select aria-label="Что за меню" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">Все меню</option>
          {Object.entries(KIND_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
        <select aria-label="Город" value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="">Все города</option>
          {cities.map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>
      {error && <p className="admin-menu__error" role="alert">{error}</p>}
      {loading ? <p className="admin-crm__loading">Загружаем список…</p> : (
        <>
          <div className="admin-crm__table-wrap">
            <table className="admin-crm__table admin-restaurants__table admin-load-notes">
              <thead><tr><th>Заведение</th><th>Меню</th><th>Почему не загружено</th><th>Комментарий</th></tr></thead>
              <tbody>{pageItems.map((item) => (
                <tr key={noteKey(item)}>
                  <td><strong>{item.name}</strong><small>{item.cities.join(', ') || 'Город не указан'}</small></td>
                  <td data-label="Меню">
                    {KIND_LABELS[item.kind]}{item.title ? `: ${item.title}` : ''}
                    {item.url && <small><a href={item.url} target="_blank" rel="noreferrer">Открыть сайт <ExternalLink size={13} /></a></small>}
                  </td>
                  <td data-label="Почему не загружено">
                    {item.reason || <span className="admin-crm__muted">Причина не записана</span>}
                    {item.reason_at && <small>{formatHealthDate(item.reason_at)}</small>}
                  </td>
                  <CommentCell item={item} onSaved={update} />
                </tr>
              ))}</tbody>
            </table>
            {!visible.length && !error && <div className="admin-menu__empty">Ничего не найдено</div>}
          </div>
          {visible.length > PAGE_SIZE && <div className="admin-health__pagination" aria-label="Пагинация списка">
            <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Назад</button>
            <span>Страница {currentPage} из {pageCount}</span>
            <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Вперёд</button>
          </div>}
        </>
      )}
    </section>
  )
}
