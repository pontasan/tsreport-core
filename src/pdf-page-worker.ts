import { readSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import type { PdfBatchOptions } from './pdf-batch.js'
import { PdfImporter } from './pdf/pdf-page-importer.js'

export interface PdfBatchInput {
  fd: number
  length: number
  options?: PdfBatchOptions['importOptions']
}

const { fd, length, options } = workerData as PdfBatchInput
// The parent owns the handle. Positioned reads never change its cursor.
const importer = PdfImporter.open({
  length,
  read(offset, count) {
    const bytes = new Uint8Array(count)
    let pos = 0
    while (pos < count) {
      const n = readSync(fd, bytes, pos, count - pos, offset + pos)
      if (!n) throw new Error('PDF input ended during range read')
      pos += n
    }
    return bytes
  },
}, options)
const pageCount = importer.pageCount
const port = parentPort!
port.on('message', function (index: number | null) {
  if (index === null) {
    importer.close()
    port.close()
    return
  }
  const page = importer.importPage(index, options)
  port.postMessage({ index, page, pageCount })
})
port.postMessage({ pageCount })
