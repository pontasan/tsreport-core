import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodePngRgba } from '../../src/image/png-encoder.js'
import { PdfContentLexer } from '../../src/pdf/content-lexer.js'
import { decodeCanvasImage, type CanvasImageJob } from '../../src/pdf/pdf-image-importer.js'
import { deflateSync } from 'node:zlib'
import { parsePdf, PdfName, PdfStream, type PdfDict } from '../../src/pdf/pdf-parser.js'
import { PdfBackend } from '../../src/renderer/pdf-backend.js'
import { bitmapMatchesImage } from '../../src/renderer/canvas-image-sampling.js'
import { PdfCanvasViewer } from '../../src/renderer/pdf-canvas-viewer.js'
import { CanvasBackend, renderDecoded } from '../../src/renderer/canvas-backend.js'

vi.mock('../../src/renderer/canvas-image-sampling.js', () => ({
  bitmapMatchesImage: vi.fn(async () => true),
}))

function fixture(width: number, interpolate = false): Uint8Array {
  const image = encodePngRgba(2, 1, new Uint8Array([3, 4, 5, 255, 11, 12, 13, 255]))
  const pdf = new PdfBackend({ fonts: {}, images: { stamp: image } })
  pdf.beginDocument()
  for (const w of [width, width + 1]) {
    pdf.beginPage(w, 20)
    pdf.drawImage(0, 0, 2, 1, 'stamp', { interpolate })
    pdf.drawImage(4, 5, 2, 1, 'stamp', { interpolate })
    pdf.endPage()
  }
  pdf.endDocument()
  return pdf.toUint8Array()
}

class ImageWorker {
  onmessage!: (e: { data: unknown }) => void
  onerror!: (e: { message: string }) => void
  document?: ReturnType<typeof parsePdf>
  terminate = vi.fn()
  postMessage = vi.fn(({ source, job }: { source?: Uint8Array, job: CanvasImageJob }) => {
    if (source) this.document = parsePdf(source)
    const result = decodeCanvasImage(this.document!, job)
    queueMicrotask(() => this.onmessage({ data: result }))
  })
}

function context() {
  return {
    canvas: { width: 0, height: 0, style: { width: '', height: '' } },
    getImageData: vi.fn((_x, _y, width, height) => ({ width, height })),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PDF canvas viewer', () => {
  it('decodes a repeated object once and reuses only the matching frame', async () => {
    const worker = new ImageWorker()
    const viewer = new PdfCanvasViewer(() => worker as unknown as Worker, 1)
    const ctx = context()
    const close = vi.fn()
    vi.stubGlobal('ImageData', class { constructor(public data: Uint8ClampedArray) {} })
    vi.stubGlobal('createImageBitmap', async (pixels: ImageData) => {
      expect(Array.from(pixels.data)).toEqual([3, 4, 5, 255, 11, 12, 13, 255])
      return { close }
    })
    const paint = vi.spyOn(CanvasBackend, renderDecoded).mockImplementation(async (page, _, options, images) => {
      expect(images.size).toBe(2)
      expect(new Set(images.values()).size).toBe(1)
      ctx.canvas.width = page.width * options.scale!
      ctx.canvas.height = page.height * options.scale!
      ctx.canvas.style.width = ctx.canvas.width + 'px'
    })
    const source = fixture(40)
    await viewer.render(source, 0, ctx, 1, 1)
    expect(close).toHaveBeenCalledTimes(1)
    const other = context()
    await viewer.render(source.slice(), 0, other, 1, 1)
    expect(other.canvas.width).toBe(40)
    expect(other.canvas.style.width).toBe('40px')
    expect(other.putImageData).toHaveBeenCalledOnce()
    expect(worker.postMessage).toHaveBeenCalledOnce()
    await viewer.render(source, 1, ctx, 1, 1)
    expect(ctx.canvas.width).toBe(41)
    await viewer.render(source, 1, ctx, 2, 1)
    expect(ctx.canvas.width).toBe(82)
    expect(worker.postMessage.mock.calls[1]![0].source).toBeUndefined()
    source[0] = 0
    await expect(viewer.render(source, 1, ctx, 2, 1)).rejects.toThrow()
    expect(paint).toHaveBeenCalledTimes(3)
    viewer.close()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('keeps non-interpolated gray planes compact with either image sampler', () => {
    const width = 4096, height = 2048
    const samples = new Uint8Array(width * height)
    samples[0] = 137
    samples[samples.length - 1] = 251
    const dict: PdfDict = new Map()
    dict.set('Width', width)
    dict.set('Height', height)
    dict.set('BitsPerComponent', 8)
    dict.set('ColorSpace', new PdfName('DeviceGray'))
    dict.set('Filter', new PdfName('FlateDecode'))
    dict.set('Interpolate', false)
    const doc = parsePdf(fixture(40))
    vi.spyOn(doc, 'getObject').mockReturnValue(new PdfStream(dict, deflateSync(samples)))
    for (const imageElement of [true, false]) {
      const result = decodeCanvasImage(doc, {
        width, height, imageElement, object: 1, generation: 0, id: 'mask',
        fillColor: '#000000', flipX: false, flipY: false, nativeCmyk: false, blackPointCompensation: false,
      })
      expect(result).toMatchObject({ width, height, gray: true })
      expect(Buffer.from(result.bytes).equals(samples)).toBe(true)
    }
  })

  it('uses the image element sampler for non-interpolated images when bitmap ties differ', async () => {
    vi.mocked(bitmapMatchesImage).mockResolvedValueOnce(false)
    const worker = new ImageWorker()
    const viewer = new PdfCanvasViewer(() => worker as unknown as Worker, 1)
    const paint = vi.spyOn(CanvasBackend, renderDecoded).mockImplementation(async (_, __, options, decoded) => {
      expect(decoded.size).toBe(0)
      const [first, second] = Object.values(options.images!)
      expect(first).toBe(second)
      expect(Array.from((first as Uint8Array).slice(0, 4))).toEqual([137, 80, 78, 71])
    })
    const source = fixture(40)
    for (const index of [0, 1]) await viewer.render(source, index, context(), 1, 1)
    expect(paint).toHaveBeenCalledTimes(2)
    expect(worker.postMessage.mock.calls.map(([{ job }]) => job.imageElement)).toEqual([true, true])
    viewer.close()
  })

  it('preserves encoded image sources for browser interpolation', async () => {
    const worker = new ImageWorker()
    const viewer = new PdfCanvasViewer(() => worker as unknown as Worker, 1)
    vi.spyOn(CanvasBackend, renderDecoded).mockImplementation(async (_, __, options, decoded) => {
      expect(decoded.size).toBe(0)
      const [first, second] = Object.values(options.images!)
      expect(first).toBe(second)
      expect(Array.from((first as Uint8Array).slice(0, 4))).toEqual([137, 80, 78, 71])
    })
    await viewer.render(fixture(40, true), 0, context(), 1, 1)
    expect(worker.postMessage).toHaveBeenCalledOnce()
    viewer.close()
  })

  it('rejects overlapping renders and releases failed workers', async () => {
    const worker = new ImageWorker()
    worker.postMessage.mockImplementation(() => queueMicrotask(() => worker.onerror({ message: 'decode failed' })))
    const viewer = new PdfCanvasViewer(() => worker as unknown as Worker, 1)
    const source = fixture(20)
    const pending = viewer.render(source, 0, context(), 1, 1)
    await expect(viewer.render(source, 0, context(), 1, 1)).rejects.toThrow('already in progress')
    await expect(pending).rejects.toThrow('decode failed')
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(() => new PdfCanvasViewer(() => worker as unknown as Worker, 0)).toThrow('positive integer')
  })

  it('preserves decimal conversion for signs, long mantissas and malformed tokens', () => {
    const numbers = ['-0', '.3125', '+22.', '0.00000000000001', '999999999999999', '9007199254740993', '1.2.3', '3-2']
    const lexer = new PdfContentLexer(new TextEncoder().encode(numbers.join(' ')))
    for (const token of numbers) expect(lexer.next()).toEqual({ type: 'object', value: Number(token) })
  })
})
