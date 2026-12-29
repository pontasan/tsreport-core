import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { importPdfFilePages } from 'tsreport-core/pdf-batch'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { decodePng, PdfImporter } from 'tsreport-core/node'

const cjs = createRequire(import.meta.url)('tsreport-core/pdf-batch')
const jpeg = new Uint8Array(readFileSync(new URL('./fixtures/images/cmyk-adobe.jpg', import.meta.url)))

function pdf(width) {
  const pages = 6
  const command = '0 0 2 3 re f'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R 5 0 R 6 0 R 7 0 R 8 0 R 9 0 R] /Count 6 >>',
    `<< /Length ${command.length} >>\nstream\n${command}\nendstream`,
  ]
  for (let i = 0; i < pages; i++) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width + i} 400] /Resources <<>> /Contents 3 0 R >>`)
  }
  return assemble(objects)
}

function assemble(objects) {
  let data = '%PDF-1.7\n'
  const size = objects.length + 1
  let xref = 'xref\n0 ' + size + '\n0000000000 65535 f \n'
  for (let i = 0; i < objects.length; i++) {
    xref += String(data.length).padStart(10, '0') + ' 00000 n \n'
    data += (i + 1) + ' 0 obj\n' + objects[i] + '\nendobj\n'
  }
  return Buffer.from(data + xref + 'trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + data.length + '\n%%EOF\n', 'latin1')
}

function stream(dictionary, data) {
  return '<< ' + dictionary + ' /Length ' + data.length + ' >>\nstream\n' + data.toString('latin1') + '\nendstream'
}

function book(damaged = false) {
  const mask = deflateSync(Uint8Array.from({ length: 96 }, (_, i) => 255 - i))
  if (damaged) mask[mask.length - 1] ^= 1
  const paint = 'q 24 0 0 4 5 10 cm /I Do Q q 24 0 0 4 40 10 cm /I Do Q'
  const text = 'BT /F 12 Tf 10 50 Td <4142> Tj ET'
  return assemble([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 3 /Kids [3 0 R 4 0 R 5 0 R] /MediaBox [0 0 120 100] /Resources << /Font << /F 6 0 R >> /XObject << /I 8 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 10 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Contents 11 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Contents 11 0 R /Rotate 90 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 7 0 R >>',
    stream('', '1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0041> <03A9> <0042> <00660069> endbfchar'),
    stream('/Type /XObject /Subtype /Image /Width 24 /Height 4 /BitsPerComponent 8 /ColorSpace /DeviceCMYK /Filter /DCTDecode /SMask 9 0 R', Buffer.from(jpeg)),
    stream('/Type /XObject /Subtype /Image /Width 24 /Height 4 /BitsPerComponent 8 /ColorSpace /DeviceGray /Filter /FlateDecode', mask),
    stream('', ' '.repeat(65536) + text),
    stream('/Filter /FlateDecode', deflateSync(text + ' ' + paint)),
  ])
}
test('batch imports isolate files and wait for the consumer before releasing a worker', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  async function check(importPages, width, budget) {
    const path = join(root, width + '.pdf')
    const bytes = pdf(width)
    await writeFile(path, bytes)
    const doc = PdfImporter.open(bytes)
    const seen = new Set()
    let busy = false
    try {
      const count = await importPages(path, { concurrency: 2, memoryBudgetMiB: budget }, async (page, index, total) => {
        assert.equal(busy, false)
        busy = true
        await new Promise(resolve => setTimeout(resolve, 3))
        assert.equal(total, doc.pageCount)
        assert(!seen.has(index))
        seen.add(index)
        assert.deepEqual(page, doc.importPage(index))
        busy = false
      })
      assert.equal(count, 6)
      assert.equal(seen.size, 6)
    } finally {
      doc.close()
    }
  }
  await Promise.all([check(importPdfFilePages, 150, 3072), check(cjs.importPdfFilePages, 250, 1536)])
})

test('batch propagates source errors, cancellation and failed writes without late deliveries', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'book.pdf')
  const options = { memoryBudgetMiB: 3072, concurrency: 2 }
  await assert.rejects(importPdfFilePages(path, { ...options, memoryBudgetMiB: 1535 }, assert.fail), RangeError)
  await assert.rejects(importPdfFilePages(path, { ...options, concurrency: 0 }, assert.fail), RangeError)
  await writeFile(path, 'invalid')
  await assert.rejects(importPdfFilePages(path, options, assert.fail), /PDF/)
  await writeFile(path, pdf(220))
  const stop = new AbortController()
  let calls = 0
  await assert.rejects(importPdfFilePages(path, { ...options, signal: stop.signal }, () => {
    calls++
    stop.abort(new Error('stop import'))
  }), /stop import/)
  assert.equal(calls, 1)
  await assert.rejects(importPdfFilePages(path, options, async () => {
    calls++
    throw new Error('write failed')
  }), /write failed/)
  assert.equal(calls, 2)
  const count = await importPdfFilePages(path, options, () => { calls++ })
  assert.equal(count, 6)
  assert.equal(calls, 8)
})

test('one worker fits the smallest budget and a changed input cannot complete', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'book.pdf')
  await writeFile(path, pdf(150))
  let workers = 0
  function countWorker() { workers++ }
  process.on('worker', countWorker)
  t.after(() => process.off('worker', countWorker))
  const options = { concurrency: 6, memoryBudgetMiB: 1536 }
  await assert.rejects(importPdfFilePages(path, options, async (_page, index) => {
    if (index === 0) await appendFile(path, '\n')
  }), /PDF input changed during import/)
  assert.equal(workers, 1)
})

test('serial and parallel imports preserve text, geometry, native images and every preview pixel', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'shared.pdf')
  const bytes = new Uint8Array(book())
  await writeFile(path, bytes)
  const doc = PdfImporter.open(bytes)
  t.after(() => doc.close())

  async function verify(concurrency, prefix) {
    const importOptions = { imageIdPrefix: prefix }
    const expected = { ...importOptions }
    const seen = new Set()
    const task = importPdfFilePages(path, { concurrency, memoryBudgetMiB: 3072, importOptions }, (page, index) => {
      assert(!seen.has(index))
      seen.add(index)
      assert.deepEqual(page, doc.importPage(index, expected))
      assert.equal(page.elements[0].text, '\u03a9fi')
      if (index === 0) return
      const [, first, second] = page.elements
      assert.deepEqual([first.x, first.y, second.x, second.y], index === 1 ? [5, 86, 40, 86] : [10, 5, 10, 40])
      assert.equal(first.source, prefix + '0.png')
      assert.equal(second.source, prefix + '1.png')
      const preview = page.images[first.source]
      // Digest of decoded RGBA from the original synchronous decoder, independent of PNG compression.
      const pixels = decodePng(preview).pixels
      assert.equal(createHash('sha256').update(pixels).digest('hex'), '79b1aa54be716fb538500150d4ceed526a339e1f6656b45cd79fe4aabca1ff4e')
      assert.deepEqual(first.pdfCmykJpeg.data, jpeg)
      const mask = first.pdfCmykJpeg.softMask.data.slice()
      preview[0] = 0
      first.pdfCmykJpeg.data[0] = 0
      first.pdfCmykJpeg.softMask.data[0] = 0
      assert.equal(page.images[second.source][0], 137)
      assert.deepEqual(second.pdfCmykJpeg.data, jpeg)
      assert.deepEqual(second.pdfCmykJpeg.softMask.data, mask)
    })
    importOptions.imageIdPrefix = 'changed'
    assert.equal(await task, 3)
    assert.equal(seen.size, 3)
  }

  await Promise.all([verify(1, 'single'), verify(2, 'parallel')])
})

test('a corrupt soft mask on a later page fails the batch and never delivers the damaged page', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'damaged.pdf')
  const bytes = new Uint8Array(book(true))
  await writeFile(path, bytes)
  const doc = PdfImporter.open(bytes)
  t.after(() => doc.close())
  assert.throws(() => doc.importPage(1), /invalid Adler-32 checksum/)
  for (const concurrency of [1, 2]) {
    const seen = []
    await assert.rejects(importPdfFilePages(path, { memoryBudgetMiB: 3072, concurrency }, (_page, index) => {
      seen.push(index)
    }), /invalid Adler-32 checksum/)
    // With two workers the failure may arrive before the first valid page.
    if (concurrency === 1) assert.deepEqual(seen, [0])
    else assert.ok(seen.length === 0 || (seen.length === 1 && seen[0] === 0))
  }
})

test('cancelling one reader waits for its write and leaves another reader of the same file intact', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'shared.pdf')
  await writeFile(path, pdf(120))
  const options = { memoryBudgetMiB: 3072, concurrency: 2 }
  const stop = new AbortController()
  const reason = new Error('stop this batch')
  let calls = 0
  let written = false
  let started
  const writing = new Promise(resolve => { started = resolve })
  const cancelled = importPdfFilePages(path, { ...options, signal: stop.signal }, async () => {
    calls++
    started()
    stop.abort(reason)
    await other
    written = true
  })
  const rejected = assert.rejects(cancelled, error => error === reason && written)
  const delivered = new Set()
  const other = importPdfFilePages(path, options, async (_page, index) => {
    await writing
    delivered.add(index)
  })
  await Promise.all([rejected, other])
  assert.equal(calls, 1)
  assert.equal(delivered.size, 6)
})

test('an abort keeps its original reason when the in-flight write also fails', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf-pages-'))
  t.after(() => rm(root, { recursive: true }))
  const path = join(root, 'cancel.pdf')
  await writeFile(path, pdf(120))
  const stop = new AbortController()
  const reason = new Error('cancelled before write failure')
  await assert.rejects(importPdfFilePages(path, { memoryBudgetMiB: 1536, signal: stop.signal }, async () => {
    stop.abort(reason)
    await Promise.resolve()
    throw new Error('late write failure')
  }), error => error === reason)
})
