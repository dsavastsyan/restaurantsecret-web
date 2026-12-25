// Открытка подарка файлом. Те же цвета и расположение, что в письме (pd-api lib/gift-card.js).
const GRADIENTS = {
  base: ['#fe6258', '#ff8121'],
  birthday: ['#8a3ffc', '#ff6b8b'],
  new_year: ['#17233f', '#b2455a'],
  custom: ['#fe6258', '#ff8121'],
}

const escapeXml = (value) => String(value ?? '').replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch])

// Заголовок и имена задаёт покупатель: длинные уменьшаются, чтобы не выйти за край открытки.
export function fitFontSize(text, base, width = 850, glyphRatio = 0.62) {
  const length = [...String(text ?? '')].length || 1
  return Math.min(base, Math.floor(width / (length * glyphRatio)))
}

export function giftCardSvg({ title, recipient_name, sender_name, term_months, code, occasion }) {
  const [from, to] = GRADIENTS[occasion] || GRADIENTS.base
  const names = `${recipient_name} от ${sender_name} · подписка на ${term_months === 12 ? '1 год' : '6 месяцев'}`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="960" height="600" rx="40" fill="url(#g)"/><text x="55" y="100" fill="white" font-family="Arial, sans-serif" font-size="50" font-weight="bold">AnyEat</text><text x="55" y="275" fill="white" font-family="Georgia, serif" font-size="${fitFontSize(title, 64)}">${escapeXml(title)}</text><text x="55" y="330" fill="white" font-family="Arial, sans-serif" font-size="${fitFontSize(names, 30)}">${escapeXml(names)}</text><rect x="55" y="435" width="850" height="100" rx="20" fill="#ffffff" fill-opacity=".2"/><text x="85" y="500" fill="white" font-family="Arial, sans-serif" font-size="30">Код</text><text x="200" y="498" fill="white" font-family="Menlo, Consolas, monospace" font-size="34" font-weight="bold">${escapeXml(code)}</text></svg>`
}

// PNG, а не SVG: SVG на телефоне не открывается картинкой и не пересылается в мессенджер.
export async function giftCardPng(gift) {
  const url = URL.createObjectURL(new Blob([giftCardSvg(gift)], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 600
    canvas.getContext('2d').drawImage(image, 0, 0)
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('card_render_failed'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
