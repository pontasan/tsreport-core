import { encodePngRgba } from '../image/png-encoder.js'
import { bitmapMatchesImage } from './canvas-image-sampling.js'
import { createReport } from '../layout/engine.js'
import { canvasImport, PdfImporter } from '../pdf/pdf-page-importer.js'
import type { CanvasImageJob } from '../pdf/pdf-image-importer.js'
import { CanvasBackend, renderDecoded, type DecodedImage } from './canvas-backend.js'

type ImagePixels = { gray?: boolean, width: number, height: number, bytes: Uint8Array<ArrayBuffer> }
type Frame = { index: number, scale: number, dpr: number, pixels: ImageData, width: string, height: string }

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/** Reuse the worker pool and the last complete frame across sequential page requests. */
export class PdfCanvasViewer {
  private workers: Worker[] = []
  private loaded = new Set<Worker>()
  private source?: Uint8Array
  private document?: PdfImporter
  private last?: Frame
  private busy = false
  private useBitmaps?: boolean

  constructor(private readonly createWorker: () => Worker, private readonly count = 6) {
    if (!Number.isInteger(count) || count < 1) throw new RangeError('Worker count must be a positive integer')
  }

  /** Draw a zero-based page. The input remains owned by the caller. */
  async render(bytes: Uint8Array, index: number, ctx: CanvasRenderingContext2D, scale = 1, dpr = devicePixelRatio): Promise<void> {
    if (this.busy) throw new Error('PDF canvas render already in progress')
    this.busy = true
    try {
      await this.draw(bytes, index, ctx, scale, dpr)
    } finally {
      this.busy = false
    }
  }

  private async draw(bytes: Uint8Array, index: number, ctx: CanvasRenderingContext2D, scale: number, dpr: number) {
    if (!this.source || !sameBytes(this.source, bytes)) {
      const source = new Uint8Array(bytes)
      this.document = PdfImporter.open(source)
      this.source = source
      this.last = undefined
      this.loaded.clear()
    }
    const last = this.last
    const canvas = ctx.canvas
    if (last && last.index === index && last.scale === scale && last.dpr === dpr) {
      canvas.width = last.pixels.width
      canvas.height = last.pixels.height
      canvas.style.width = last.width
      canvas.style.height = last.height
      ctx.putImageData(last.pixels, 0, 0)
      return
    }

    const jobs: CanvasImageJob[] = []
    const ids = new Map<string, string[]>()
    const unique = new Map<string, string>()
    const parts = new Map<string, { pixels: Uint8ClampedArray<ArrayBuffer>, remaining: number }>()
    const page = this.document![canvasImport](index, job => {
      // A stream used as a stencil also depends on the current paint.
      const key = [job.object, job.generation, job.fillColor, job.blackPointCompensation, job.flipX, job.flipY].join('/')
      const existing = unique.get(key)
      if (existing) {
        ids.get(existing)!.push(job.id)
        return
      }
      unique.set(key, job.id)
      ids.set(job.id, [job.id])
      const grid = job.grid
      const strips = grid ? Math.ceil((job.height - grid.offset) / grid.step) : job.height
      const count = grid ? Math.min(6, this.count, strips)
        : job.nativeCmyk && job.width * job.height >= 5000000 ? Math.min(3, this.count, strips) : 1
      if (count > 1) {
        parts.set(job.id, { pixels: new Uint8ClampedArray(job.width * job.height * 4), remaining: count })
        const step = grid?.step ?? 1
        const offset = grid?.offset ?? 0
        for (let i = 0; i < count; i++) {
          const start = i === 0 ? 0 : offset + Math.floor(strips * i / count) * step
          const end = i === count - 1 ? job.height : offset + Math.floor(strips * (i + 1) / count) * step
          jobs.push({ ...job, rows: { start, end } })
        }
      } else jobs.push(job)
    })
    if (jobs.length && this.useBitmaps === undefined) this.useBitmaps = await bitmapMatchesImage()
    const decoded = new Map<string, DecodedImage>()
    const bitmaps: ImageBitmap[] = []
    jobs.sort((a, b) => b.width * b.height - a.width * a.height)
    let next = 0
    const tasks: Promise<void>[] = []
    const run = async (worker: Worker, source?: Uint8Array) => {
      while (next < jobs.length) {
        const job = jobs[next++]!
        if (!this.useBitmaps && !job.rows) job.imageElement = true
        const result = await new Promise<ImagePixels>((resolve, reject) => {
          worker.onmessage = e => resolve(e.data)
          worker.onerror = e => reject(new Error(e.message))
          worker.onmessageerror = () => reject(new Error('Could not read image worker response'))
          worker.postMessage({ job, source })
        })
        source = undefined
        const aliases = ids.get(job.id)!
        if (result.gray) {
          for (const id of aliases) decoded.set(id, { gray: result.bytes, width: result.width, height: result.height })
          continue
        }
        if (!result.width) {
          for (const id of aliases) page.images[id] = result.bytes
          continue
        }
        let pixels: ImageData
        if (job.rows) {
          const part = parts.get(job.id)!
          part.pixels.set(result.bytes, job.rows.start * result.width * 4)
          if (--part.remaining) continue
          parts.delete(job.id)
          if (!this.useBitmaps) {
            const png = encodePngRgba(job.width, job.height, new Uint8Array(part.pixels.buffer), 0)
            for (const id of aliases) page.images[id] = png
            continue
          }
          pixels = new ImageData(part.pixels, job.width, job.height)
        } else {
          pixels = new ImageData(new Uint8ClampedArray(result.bytes.buffer), result.width, result.height)
        }
        const bitmap = await createImageBitmap(pixels)
        bitmaps.push(bitmap)
        for (const id of aliases) decoded.set(id, bitmap)
      }
    }
    try {
      for (let i = 0; i < Math.min(this.count, jobs.length); i++) {
        const worker = this.workers[i] ??= this.createWorker()
        tasks.push(run(worker, this.loaded.has(worker) ? undefined : this.source))
        this.loaded.add(worker)
      }
      const doc = createReport({
        page: { width: page.width, height: page.height, margins: { top: 0, bottom: 0, left: 0, right: 0 } },
        bands: { details: [{ height: page.height, elements: page.elements }] },
        styles: page.styles,
      }, { rows: [{}] }, { resources: { images: page.images } })
      await Promise.all(tasks)
      await CanvasBackend[renderDecoded](doc.pages[0]!, ctx, {
        scale, devicePixelRatio: dpr, images: { ...doc.images, ...page.images },
      }, decoded)
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
      this.last = { index, scale, dpr, pixels, width: canvas.style.width, height: canvas.style.height }
    } catch (error) {
      next = jobs.length
      await Promise.allSettled(tasks)
      this.release()
      throw error
    } finally {
      for (const bitmap of bitmaps) bitmap.close()
    }
  }

  /** Release worker documents, the source buffer and cached pixels. */
  close(): void {
    if (this.busy) throw new Error('Cannot close during PDF canvas render')
    this.release()
  }

  private release(): void {
    for (const worker of this.workers) worker.terminate()
    this.workers = []
    this.loaded.clear()
    this.last = undefined
    this.source = undefined
    this.document = undefined
  }
}
