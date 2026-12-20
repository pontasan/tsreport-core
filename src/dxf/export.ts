import type { Font } from '../font.js'
import { winAnsiCodeForCodePoint } from '../pdf/pdf-encoding.js'
import { PdfBackend, type PdfBackendOptions } from '../renderer/pdf-backend.js'
import { render } from '../renderer/renderer.js'
import { SvgBackend } from '../renderer/svg-backend.js'
import type { RenderNode } from '../types/render.js'
import { renderDxfToDocument, type DxfInput, type DxfRenderOptions } from './render.js'

export interface DxfToPdfOptions extends DxfRenderOptions {
  pdfOptions?: Omit<PdfBackendOptions, 'fonts' | 'standardFonts'>
}

export const DXF_STANDARD_PDF_FONTS: Readonly<Record<string, string>> = {
  Helvetica: 'Helvetica',
  'Helvetica-Bold': 'Helvetica-Bold',
  'Helvetica-Oblique': 'Helvetica-Oblique',
  'Helvetica-BoldOblique': 'Helvetica-BoldOblique',
  Courier: 'Courier',
  'Courier-Bold': 'Courier-Bold',
  'Courier-Oblique': 'Courier-Oblique',
  'Courier-BoldOblique': 'Courier-BoldOblique',
  'Times-Roman': 'Times-Roman',
  'Times-Bold': 'Times-Bold',
  'Times-Italic': 'Times-Italic',
  'Times-BoldItalic': 'Times-BoldItalic',
  Symbol: 'Symbol',
}

function adaptStandardPdfTextNodes(nodes: RenderNode[], embeddedFonts: Readonly<Record<string, Font>>): void {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    if (node.type === 'group') {
      adaptStandardPdfTextNodes(node.children, embeddedFonts)
    } else if (node.type === 'text' && !(node.fontId in embeddedFonts)) {
      let hasNonWinAnsi = false
      for (const ch of node.text) {
        if (winAnsiCodeForCodePoint(ch.codePointAt(0)!) === null) {
          hasNonWinAnsi = true
          break
        }
      }
      if (hasNonWinAnsi) {
        let safe = ''
        for (const ch of node.text) {
          safe += winAnsiCodeForCodePoint(ch.codePointAt(0)!) !== null ? ch : '?'
        }
        nodes[i] = {
          ...node,
          text: safe,
          actualText: node.actualText ?? node.text,
        }
      }
    }
  }
}

/**
 * Convert a DXF drawing (bytes, string, or `DxfDocument`) directly into a PDF `Uint8Array`.
 */
export function dxfToPdf(input: DxfInput, options: DxfToPdfOptions = {}): Uint8Array {
  const renderDoc = renderDxfToDocument(input, {
    ...options,
    plotMode: options.plotMode ?? true,
  })
  const fonts: Record<string, Font> = options.fonts ? { ...options.fonts } : {}
  const standardFonts: Record<string, string> = {}
  for (const [k, v] of Object.entries(DXF_STANDARD_PDF_FONTS)) {
    if (!(k in fonts)) standardFonts[k] = v
  }
  for (const page of renderDoc.pages) {
    adaptStandardPdfTextNodes(page.children, fonts)
  }
  const backend = new PdfBackend({
    ...options.pdfOptions,
    fonts,
    ...(Object.keys(standardFonts).length > 0 ? { standardFonts } : {}),
    ...(renderDoc.images ? { images: { ...renderDoc.images, ...options.pdfOptions?.images } } : {}),
  })
  render(renderDoc, backend)
  return backend.toUint8Array()
}

/**
 * Convert a DXF drawing (bytes, string, or `DxfDocument`) into SVG markup string(s) for Web display.
 */
export function dxfToSvgPages(input: DxfInput, options: DxfRenderOptions = {}): string[] {
  const renderDoc = renderDxfToDocument(input, options)
  const svgBackend = new SvgBackend({
    ...(options.fonts ? { fonts: { ...options.fonts } } : {}),
    ...(renderDoc.images ? { images: renderDoc.images } : {}),
  })
  render(renderDoc, svgBackend)
  return svgBackend.getPages()
}

/**
 * Convert a DXF drawing into a single SVG markup string (first page / Model Space) for Web display.
 */
export function dxfToSvg(input: DxfInput, options: DxfRenderOptions = {}): string {
  return dxfToSvgPages(input, options)[0] ?? ''
}
