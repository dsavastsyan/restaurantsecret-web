# Юридические документы

- Текущая редакция согласия — от 28.12.2026: источник `pdn-consent-2026-12-28.md` и датированный PDF. Редакция 25.12.2026 передана владельцем в виде готового PDF без исходного .md. [29.11.2026](pdn-consent-2026-11-29.md) и [24.10.2026](pdn-consent-2026-10-24.md) — архив.
- Текущая политика выбирается в `src/pages/Privacy.jsx`, архив регистрируется в `src/pages/legal-versions/registry.js`. Прямые HTML-входы для текущей и архивных политик перечислены в `scripts/generate-spa-entrypoints.js`.
- Текущий PDF: `/legal/pdn-consent.pdf`; датированная копия: `/legal/versions/pdn-consent-2026-12-28.pdf`. Редакция 25.12.2026: `/legal/versions/pdn-consent-2026-12-25.pdf`. Прежние редакции: `/legal/versions/pdn-consent-2026-11-29.pdf`, `/legal/versions/pdn-consent-2026-10-24.pdf`.
- Предыдущий PDF сохранён побайтно: `/legal/archive/pdn-consent-before-2026-10-24.pdf`. У него не было даты собственной редакции; дата политики внутри него не используется как дата публикации согласия.
- Ссылки на архив доступны на `/privacy#legal-archive`. Старые snapshots и архивные PDF не изменяются.

Воспроизведение PDF (Python с `reportlab`, шрифты Arial с кириллицей; пути к шрифтам можно заменить):

```sh
python3 scripts/generate-pdn-consent.py \
  docs/legal/pdn-consent-2026-12-28.md \
  public/legal/versions/pdn-consent-2026-12-28.pdf \
  --font '/System/Library/Fonts/Supplemental/Arial.ttf' \
  --bold-font '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
cp public/legal/versions/pdn-consent-2026-12-28.pdf public/legal/pdn-consent.pdf
```

При следующем обновлении создаются новый датированный источник и PDF. Предыдущие версии сохраняются, новые ссылки добавляются в архив. Если меняется политика, для неё создаётся отдельный snapshot и ссылка. Обновление документов само по себе не переоформляет старые согласия и не меняет серверную логику их получения.
