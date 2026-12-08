import assert from 'node:assert/strict'
import test from 'node:test'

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
