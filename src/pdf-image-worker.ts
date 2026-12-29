import { parsePdf, type PdfDocument } from './pdf/pdf-parser.js'
import { decodeCanvasImage, type CanvasImageJob } from './pdf/pdf-image-importer.js'

let pdf: PdfDocument
const scope = self as unknown as {
  onmessage: (e: MessageEvent) => void
  postMessage(message: unknown, transfer: Transferable[]): void
}
scope.onmessage = ({ data }: MessageEvent<{ source?: Uint8Array, job: CanvasImageJob }>) => {
  if (data.source) pdf = parsePdf(data.source, { validationMode: 'structural' })
  const image = decodeCanvasImage(pdf, data.job)
  scope.postMessage(image, [image.bytes.buffer])
}
