import type { ElementDef, PdfFormPaintDef, PdfFormScopeDef, PdfRawValueDef } from '../types/template.js'
import type { RenderGroup, RenderNode } from '../types/render.js'
import { PdfDocument, PdfName, PdfStream, type PdfDict, type PdfValue } from './pdf-parser.js'
import { rawPdfValue } from './pdf-image-importer.js'
import { pdfPreviewDigest } from './pdf-cmyk-image.js'

/** A Form has its own user space and resource namespace. Associate each
 * paint and its state changes with the element produced by the interpreter.
 * Nested Forms are separate editable groups, never source content streams. */
export class FormPaintRecorder {
  private pending: PdfFormPaintDef = []
  private readonly bindings: Record<string, PdfRawValueDef> = Object.create(null)
  private readonly images: Record<string, string> = Object.create(null)
  private readonly nestedImages = new Set<string>()
  private readonly objects: Record<string, PdfRawValueDef> = Object.create(null)
  private count = 0
  private unboundObject = false

  constructor(private readonly doc: PdfDocument, private readonly resources: PdfDict) {}

  record(operator: string, operands: PdfValue[]): void {
    if (this.pending[this.pending.length - 1]?.operator === 'Do') this.unboundObject = true
    this.pending.push({
      operator,
      operands: operands.map(v => rawPdfValue(this.doc, v, new Set<object>())),
    })
  }

  bind(element: ElementDef): void {
    if (element.type === 'frame' && element.pdfForm) {
      const child = element.pdfForm.paintScope
      if (child) for (const key of Object.keys(child.images)) this.nestedImages.add(key)
    }
    element.pdfPaint = this.pending
    this.pending = []
    this.count++
  }

  get complete(): boolean {
    return !this.unboundObject && this.pending[this.pending.length - 1]?.operator !== 'Do'
  }

  finish(elements: ElementDef[], images: Record<string, Uint8Array>): PdfFormScopeDef | undefined {
    if (!this.complete) return undefined
    for (const key of ['Font', 'ExtGState', 'ColorSpace', 'Shading', 'Pattern', 'Properties']) {
      const value = this.resources.get(key)
      if (value !== undefined) this.bindings[key] = rawPdfValue(this.doc, value, new Set<object>())
    }
    const objects = this.doc.resolve(this.resources.get('XObject') ?? null)
    if (objects instanceof Map) {
      for (const [name, value] of objects) {
        const image = this.doc.resolve(value)
        if (!(image instanceof PdfStream)) continue
        const subtype = this.doc.resolve(image.dict.get('Subtype') ?? null)
        if (subtype instanceof PdfName && subtype.name === 'Image') {
          this.objects[name] = rawPdfValue(this.doc, image, new Set<object>())
        }
      }
    }
    for (const id of Object.keys(images)) {
      if (!this.nestedImages.has(id)) this.images[id] = pdfPreviewDigest(images[id]!)
    }
    return {
      resources: this.bindings, objects: this.objects, images: this.images,
      tail: this.pending, count: this.count, digest: formContentDigest(elements),
    }
  }
}

const encoder = new TextEncoder()

/** The template and the render tree have different coordinate conventions.
 * Seal each representation separately. A nested Form owns its children. */
export function formContentDigest(nodes: ElementDef[] | RenderNode[]): string {
  // Font programs and image buffers can be shared by thousands of marks.
  // Never share this cache across checks: a caller can mutate the bytes in place.
  const digests = new Map<ArrayBufferView, string>()
  function digestPart(this: { pdfForm?: unknown }, key: string, value: unknown): unknown {
    if (key === 'pdfPaint' || key === 'paintScope') return undefined
    if (this.pdfForm && (key === 'children' || key === 'elements')) return undefined
    if (ArrayBuffer.isView(value)) {
      let digest = digests.get(value)
      if (digest === undefined) {
        digest = pdfPreviewDigest(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
        digests.set(value, digest)
      }
      return digest
    }
    return value
  }
  return pdfPreviewDigest(encoder.encode(JSON.stringify(nodes, digestPart)))
}

export type FormPaint = { instructions: PdfFormPaintDef, child?: RenderGroup, formIndex?: number }

/** Walk actual render order. Clip and graphics-state groups are scopes,
 * while a nested Form is a paint in its parent and owns a new scope. */
export function collectFormPaints(nodes: RenderNode[], paints: FormPaint[]): boolean {
  for (const node of nodes) {
    if (node.pdfPaint) {
      if (node.type === 'group' && node.pdfForm) {
        if (!node.pdfForm.paintScope) return false
        paints.push({ instructions: node.pdfPaint, child: node })
      } else {
        paints.push({ instructions: node.pdfPaint })
      }
    } else if (node.type === 'group' && !node.pdfForm) {
      if (!collectFormPaints(node.children, paints)) return false
    } else return false
  }
  return true
}
