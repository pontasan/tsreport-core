import { CanvasBackend, type CanvasBackendOptions } from './renderer/canvas-backend.js'
import type { RenderPage } from './types/render.js'

export * from './index.js'
export {
  prepareBrowserPdfImageResources,
  type BrowserPdfImageResources,
  type BrowserPdfImagePreparationOptions,
} from './renderer/browser-raster-image-decoder.js'

/** Produce a lossless, fixed-resolution browser preview for static delivery. */
export async function renderPageToPng(
  page: RenderPage,
  options: Omit<CanvasBackendOptions, 'onImagesReady'> = {},
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D context is unavailable')
  await CanvasBackend.renderPage(page, context, options)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob === null) reject(new Error('Canvas could not encode the page as PNG'))
      else resolve(blob)
    }, 'image/png')
  })
}
export { PdfCanvasViewer } from './renderer/pdf-canvas-viewer.js'
