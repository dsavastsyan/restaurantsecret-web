import assert from 'node:assert/strict'
import test from 'node:test'

import { JPEG_QUALITY, prepareUpload, scaledSize } from '../src/lib/kbjuImage.js'
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  addFiles,
  errorCopyKey,
  fileContentType,
  normalizeMenuLink,
  sendMenuSubmission,
} from '../src/lib/kbjuSubmission.js'

const photo = (name = 'menu.jpg', type = 'image/jpeg', size = 100) => ({ name, type, size })

function fakeApi({ submitError } = {}) {
  const calls = { presign: [], upload: [], submit: [] }
  return {
    calls,
    // В node нет canvas: пересохранение проверяется отдельными тестами ниже.
    prepare: async (file, contentType) => ({ body: file, contentType }),
    presign: async (body) => {
      calls.presign.push(body)
      return { upload_id: `up_${calls.presign.length}`, upload_url: 'https://example.test/u' }
    },
    upload: async (ticket) => { calls.upload.push(ticket.upload_id) },
    submit: async (body) => {
      calls.submit.push(body)
      if (submitError) throw submitError
    },
  }
}

test('accepts photos and PDF up to 10 MB, at most 10 files', () => {
  assert.equal(fileContentType(photo('a.pdf', '')), 'application/pdf')
  assert.equal(fileContentType(photo('a.heic', 'image/heic')), null)
  assert.equal(addFiles([], [photo('big.jpg', 'image/jpeg', MAX_FILE_BYTES + 1)]).rejected, true)
  const many = addFiles([], Array.from({ length: MAX_FILES + 1 }, () => photo()))
  assert.equal(many.files.length, MAX_FILES)
  assert.equal(many.overflow, true)
})

test('menu link is always https', () => {
  assert.equal(normalizeMenuLink('  '), '')
  assert.equal(normalizeMenuLink('example.com/menu'), 'https://example.com/menu')
  assert.equal(normalizeMenuLink('http://example.com/menu'), 'https://example.com/menu')
  assert.equal(normalizeMenuLink('javascript:alert(1)'), null)
  assert.equal(normalizeMenuLink('меню на сайте'), null)
  assert.equal(normalizeMenuLink('menu'), null)
})

test('server errors map to proofread strings', () => {
  assert.equal(errorCopyKey({ status: 429 }), 'error_limit')
  assert.equal(errorCopyKey({ status: 400, payload: { error: 'invalid_attachment' } }), 'error_file')
  assert.equal(errorCopyKey({ status: 400, payload: { error: 'need_file_or_link' } }), 'need_something')
  assert.equal(errorCopyKey({ status: 502, payload: { error: 'upload_service_failed' } }), 'error_send')
  assert.equal(errorCopyKey(new TypeError('network')), 'error_send')
})

test('files are uploaded first and consent is sent only with files', async () => {
  const api = fakeApi()
  await sendMenuSubmission(
    { fields: { restaurant_name: ' Кафе ', city: '', url: '' }, files: [photo(), photo('m.pdf', 'application/pdf')] },
    api,
  )
  assert.deepEqual(api.calls.presign[1], { content_type: 'application/pdf', byte_size: 100 })
  assert.deepEqual(api.calls.submit[0], { restaurant_name: 'Кафе', upload_ids: ['up_1', 'up_2'], consent: true })

  const linkOnly = fakeApi()
  await sendMenuSubmission({ fields: { restaurant_name: 'Кафе', url: 'https://example.com/' } }, linkOnly)
  assert.deepEqual(linkOnly.calls.submit[0].upload_ids, [])
  assert.equal(linkOnly.calls.submit[0].consent, false)
})

test('a retry reuses uploaded files unless the server rejected them', async () => {
  const files = [photo()]
  const uploaded = new Map()
  const failing = fakeApi({ submitError: { status: 502 } })
  await assert.rejects(sendMenuSubmission({ fields: {}, files, uploaded }, failing))

  const retry = fakeApi({ submitError: { payload: { error: 'invalid_attachment' } } })
  await assert.rejects(sendMenuSubmission({ fields: {}, files, uploaded }, retry))
  assert.equal(retry.calls.presign.length, 0)
  assert.equal(uploaded.size, 0)
})

function fakeCanvasEnv({ width = 4000, height = 3000, decodeFails = false } = {}) {
  const log = { drawn: null, filled: null, encoded: null }
  const context = {
    fillRect: (...args) => { log.filled = args },
    drawImage: (_image, ...args) => { log.drawn = args },
  }
  return {
    log,
    loadImage: async () => {
      if (decodeFails) throw new Error('image_decode_failed')
      return { naturalWidth: width, naturalHeight: height }
    },
    createCanvas: () => ({
      getContext: () => context,
      toBlob: (callback, type, quality) => {
        log.encoded = { type, quality }
        callback({ type, size: 42 })
      },
    }),
  }
}

test('long side of a photo is limited to 2200 px, small photos keep their size', () => {
  assert.deepEqual(scaledSize(4000, 3000), { width: 2200, height: 1650 })
  assert.deepEqual(scaledSize(3000, 4000), { width: 1650, height: 2200 })
  assert.deepEqual(scaledSize(800, 600), { width: 800, height: 600 })
})

test('photos are re-encoded to JPEG, PDF goes as is', async () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    const original = photo('menu', type)
    const env = fakeCanvasEnv()
    const ready = await prepareUpload(original, type, env)
    assert.equal(ready.contentType, 'image/jpeg')
    assert.notEqual(ready.body, original)
    assert.deepEqual(env.log.drawn, [0, 0, 2200, 1650])
    assert.deepEqual(env.log.encoded, { type: 'image/jpeg', quality: JPEG_QUALITY })
  }

  const pdf = photo('menu.pdf', 'application/pdf')
  assert.equal((await prepareUpload(pdf, 'application/pdf')).body, pdf)
})

test('presign gets the size and type of the re-encoded photo', async () => {
  const api = fakeApi()
  const env = fakeCanvasEnv()
  api.prepare = (file, contentType) => prepareUpload(file, contentType, env)
  await sendMenuSubmission({ fields: {}, files: [photo('menu.png', 'image/png', 5000)] }, api)
  assert.deepEqual(api.calls.presign[0], { content_type: 'image/jpeg', byte_size: 42 })
})

test('an undecodable photo is never uploaded and shows the file error', async () => {
  const api = fakeApi()
  const env = fakeCanvasEnv({ decodeFails: true })
  api.prepare = (file, contentType) => prepareUpload(file, contentType, env)
  const files = [photo('menu.pdf', 'application/pdf'), photo()]
  await assert.rejects(
    sendMenuSubmission({ fields: {}, files }, api),
    (error) => errorCopyKey(error) === 'error_file',
  )
  assert.deepEqual(api.calls, { presign: [], upload: [], submit: [] })
})
