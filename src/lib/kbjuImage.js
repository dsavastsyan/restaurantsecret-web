// Фото перед отправкой пересохраняются через canvas, как в приложениях: в новом файле
// нет EXIF (геометки, модели телефона и прочего). PDF уходит без изменений.

export const MAX_IMAGE_SIDE = 2200
export const JPEG_QUALITY = 0.85

export function scaledSize(width, height, maxSide = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

// Обычный <img> сам поворачивает снимок по EXIF, и на canvas он попадает уже повёрнутым.
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image_decode_failed'))
    }
    image.src = url
  })
}

const browser = {
  loadImage,
  createCanvas: () => document.createElement('canvas'),
}

async function reencodeAsJpeg(file, { loadImage: load, createCanvas }) {
  const image = await load(file)
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('image_decode_failed')
  const { width, height } = scaledSize(image.naturalWidth, image.naturalHeight)
  const canvas = createCanvas()
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas_unavailable')
  // Прозрачные места PNG и WebP в JPEG иначе станут чёрными.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
  if (!blob || blob.type !== 'image/jpeg') throw new Error('image_encode_failed')
  return blob
}

// Что именно загружать. Если фото не удалось пересохранить, оригинал не отправляется:
// ошибка выглядит как «файл не подходит».
export async function prepareUpload(file, contentType, env = browser) {
  if (contentType === 'application/pdf') return { body: file, contentType }
  try {
    return { body: await reencodeAsJpeg(file, env), contentType: 'image/jpeg' }
  } catch (cause) {
    const error = new Error('invalid_attachment', { cause })
    error.payload = { error: 'invalid_attachment' }
    throw error
  }
}
