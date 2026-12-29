import type { PdfBatchInput } from './pdf-page-worker.js'
import { closeSync, fstatSync, openSync } from 'node:fs'
import { cpus } from 'node:os'
import { Worker } from 'node:worker_threads'
import type { ImportedPage, PdfImportOptions } from './pdf/pdf-page-importer.js'

export interface PdfBatchOptions {
  /** Total admission budget in MiB. Reserve 1536 MiB per worker. */
  memoryBudgetMiB: number
  /** Additional upper bound on the number of simultaneous conversions. */
  concurrency?: number
  signal?: AbortSignal
  importOptions?: Omit<PdfImportOptions, 'onProgress' | 'fontResolver' | 'pdfxOutputProfileResolver'>
}

interface Reply {
  pageCount: number
  index?: number
  page?: ImportedPage
}

type Consumer = (page: ImportedPage, index: number, pageCount: number) => void | Promise<void>

/** Import every page exactly once. Consumers run in completion order and
 * receive a zero-based index. The file must stay immutable until completion. */
export async function importPdfFilePages(path: string, options: PdfBatchOptions, consume: Consumer): Promise<number> {
  const { memoryBudgetMiB, signal, importOptions } = options
  const processors = cpus().length
  const concurrency = options.concurrency ?? processors
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError('PDF import requires a positive worker count')
  if (!Number.isSafeInteger(memoryBudgetMiB) || memoryBudgetMiB < 1536) throw new RangeError('PDF import requires at least 1536 MiB')
  const limit = Math.min(processors, concurrency, Math.floor(memoryBudgetMiB / 1536))
  signal?.throwIfAborted()
  const fd = openSync(path, 'r')
  const workers: Worker[] = []
  let stopped = false
  let next = 0
  let pageCount = -1
  let completed = 0
  let delivering = Promise.resolve()
  let abort: () => void
  try {
    const file = fstatSync(fd, { bigint: true })
    const input: PdfBatchInput = { fd, length: Number(file.size), options: structuredClone(importOptions) }
    const total = await new Promise<number>(function (resolve, reject) {
      function fail(error: unknown): void {
        stopped = true
        reject(error)
      }
      abort = function () { fail(signal!.reason) }
      signal?.addEventListener('abort', abort, { once: true })

      function start(): void {
        const worker = new Worker(new URL('./pdf-page-worker.cjs', import.meta.url), {
          workerData: input, resourceLimits: { maxOldGenerationSizeMb: 512 },
        })
        workers.push(worker)
        let pending = -1
        let ended = false
        function request(): void {
          if (stopped) return
          if (next === pageCount) {
            ended = true
            worker.postMessage(null)
          } else {
            pending = next++
            worker.postMessage(pending)
          }
        }
        worker.once('error', fail)
        worker.once('exit', function (code: number) {
          if (stopped) return
          if (!ended || code !== 0) fail(new Error('PDF import worker exited unexpectedly'))
          else if (++completed === workers.length) resolve(pageCount)
        })
        worker.on('message', function (message: Reply) {
          if (stopped) return
          if (pageCount < 0) {
            pageCount = message.pageCount
            try {
              for (let i = 1; i < Math.min(pageCount, limit); i++) start()
            } catch (error) {
              fail(error)
              return
            }
          }
          if (message.pageCount !== pageCount || (message.index ?? -1) !== pending) {
            fail(new Error('PDF import worker returned an inconsistent page'))
            return
          }
          if (pending === -1) {
            request()
            return
          }
          const index = pending
          // No worker produces another page while its previous result is
          // buffered. Serialize downstream writes without ordering stalls.
          delivering = delivering.then(async function () {
            if (stopped) return
            await consume(message.page!, index, pageCount)
            request()
          }).then(undefined, fail)
        })
      }
      start()
    })
    const after = fstatSync(fd, { bigint: true })
    if (file.size !== after.size || file.mtimeNs !== after.mtimeNs || file.ctimeNs !== after.ctimeNs) {
      throw new Error('PDF input changed during import')
    }
    return total
  } finally {
    stopped = true
    signal?.removeEventListener('abort', abort!)
    try {
      await Promise.all(workers.map(worker => worker.terminate()))
      // Delivery failures already reject the batch. Drain the active write without replacing the first error.
      await delivering
    } finally {
      closeSync(fd)
    }
  }
}
