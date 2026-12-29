import { describe, expect, it, vi } from 'vitest'
import { createReport } from '../../src/layout/engine.js'
import { render, renderPage, renderToPdf } from '../../src/renderer/renderer.js'
import { SvgBackend } from '../../src/renderer/svg-backend.js'
import { CanvasBackend } from '../../src/renderer/canvas-backend.js'
import { PdfBackend } from '../../src/renderer/pdf-backend.js'
import { DxfBackend } from '../../src/dxf/pdfconvert.js'
import type { RenderPage } from '../../src/types/render.js'
import type { ReportTemplate } from '../../src/types/template.js'
import { pdfToText } from './pdf-test-utils.js'

describe('path-backed gradient shapes', () => {
  for (const kind of ['rectangle', 'ellipse', 'path'] as const) {
    for (const fill of [undefined, null, '#123456'] as const) {
      for (const stroke of [undefined, null, '#654321'] as const) {
        it(`resolves ${kind} fill=${fill} stroke=${stroke} through JSON, Canvas, SVG and PDF`, () => {
          const template = gradientTemplate('rectangle')
          const el = template.bands.details![0]!.elements![0]!
          Object.assign(el, { type: kind, d: 'M0 0 L30 0 L30 40 Z', fill, stroke, backcolor: '#AACC77', forecolor: '#AABBCC' })
          const doc = createReport(JSON.parse(JSON.stringify(template)), { rows: [{}] })
          const page = doc.pages[0]!
          const expectedFill = fill === undefined && kind === 'rectangle' ? '#AACC77' : fill ?? undefined
          const expectedStroke = stroke === undefined && kind === 'rectangle' ? '#AABBCC' : stroke ?? undefined
          expect(page.children[0]).toMatchObject({ children: [{ fill: expectedFill, stroke: expectedStroke }] })
          const ctx = createMockCanvasContext({ addColorStop: vi.fn() })
          renderPage(page, new CanvasBackend(ctx, { background: null }))
          expect(ctx.fill).toHaveBeenCalledTimes(expectedFill === undefined ? 0 : 1)
          expect(ctx.stroke).toHaveBeenCalledTimes(expectedStroke === undefined ? 0 : 1)
          const svg = new SvgBackend({ background: null })
          render(doc, svg)
          const markup = svg.getPages()[0]!
          expect(markup.includes(' stroke="')).toBe(expectedStroke !== undefined)
          if (expectedFill) expect(markup).toContain('fill="' + expectedFill + '"')
          else expect(markup).not.toContain('fill="#')
          const pdf = pdfToText(renderToPdf(doc, { fonts: {} }))
          expect(pdf.includes(' rg')).toBe(expectedFill !== undefined)
          expect(pdf.includes(' RG')).toBe(expectedStroke !== undefined)
        })
      }
    }
  }

  it('keeps legacy empty paint out of the renderer without removing a zero-width stroke', () => {
    const template = gradientTemplate('rectangle')
    const el = template.bands.details![0]!.elements![0]!
    Object.assign(el, { fill: '', stroke: '', strokeWidth: 0, forecolor: '#123456' })
    expect(createReport(template, { rows: [{}] }).pages[0]!.children[0]).toMatchObject({
      children: [{ fill: undefined, stroke: undefined, strokeWidth: 0 }],
    })
    Object.assign(el, { fill: '#11223300', stroke: '#123456' })
    expect(createReport(template, { rows: [{}] }).pages[0]!.children[0]).toMatchObject({
      children: [{ fill: '#11223300', stroke: '#123456', strokeWidth: 0 }],
    })
  })

  it.each(['rectangle', 'ellipse'] as const)('distinguishes omitted and invalid backgrounds on a %s', kind => {
    const template = gradientTemplate(kind)
    const el = template.bands.details![0]!.elements![0]!
    Object.assign(el, { mode: kind === 'ellipse' ? 'opaque' : 'transparent', fill: undefined, stroke: '#123456' })
    expect(createReport(template, { rows: [{}] }).pages[0]!.children[0]).toMatchObject({
      children: [{ fill: undefined, stroke: '#123456' }],
    })
    el.backcolor = 'transparent'
    const doc = createReport(template, { rows: [{}] })
    const ctx = createMockCanvasContext({ addColorStop: vi.fn() })
    for (const backend of [new CanvasBackend(ctx), new SvgBackend(), new PdfBackend({ fonts: {} }), new DxfBackend()]) {
      expect(() => render(doc, backend)).toThrow('Invalid template color')
    }
  })

  it.each(['none', 'transparent', '#1z2345', 'cmyk(0,1.2.3,0,0)'])('rejects %s on all backends', color => {
    const ctx = createMockCanvasContext({ addColorStop: vi.fn() })
    for (const backend of [new CanvasBackend(ctx, { background: null }), new SvgBackend({ background: null }), new PdfBackend({ fonts: {} }), new DxfBackend()]) {
      backend.beginDocument()
      backend.beginPage(100, 100)
      expect(() => backend.drawLine(0, 0, 20, 0, 1, color)).toThrow('Invalid template color')
      expect(() => backend.drawRect(0, 0, 20, 20, { stroke: color })).toThrow('Invalid template color')
      expect(() => backend.drawEllipse(10, 10, 5, 5, { fill: color })).toThrow('Invalid template color')
      const template = gradientTemplate('rectangle')
      const el = template.bands.details![0]!.elements![0]!
      Object.assign(el, { fill: { type: 'linearGradient', stops: [{ offset: 0, color }, { offset: 1, color: '#fff' }] } })
      const doc = createReport(template, { rows: [{}] })
      expect(() => render(doc, backend)).toThrow('Invalid template color')
    }
  })

  it('preserves a gradient path stroke with zero opacity independently of the fill', () => {
    const template = gradientTemplate('rectangle')
    const el = template.bands.details![0]!.elements![0]!
    const stops = [{ offset: 0, color: '#00f' }, { offset: 1, color: '#fff' }]
    Object.assign(el, {
      type: 'path', d: 'M0 0 L10 10', fill: null, stroke: { type: 'linearGradient', stops }, strokeOpacity: 0,
    })
    expect(createReport(template, { rows: [{}] }).pages[0]!.children[0]).toMatchObject({
      children: [{ type: 'path', fill: undefined, stroke: { type: 'linear-gradient', stops }, strokeOpacity: 0 }],
    })
  })

  it('renders rectangle gradients as PDF axial shading', () => {
    const doc = createReport(gradientTemplate('rectangle'), { rows: [{}] })
    const pdf = renderToPdf(doc, { fonts: {} })
    const text = pdfToText(pdf)
    expect(text).toContain('/ShadingType 2')
    expect(text).toContain('/Pattern cs')
    expect(text).toContain('scn')
  })

  it('renders ellipse gradients as SVG radialGradient definitions', () => {
    const doc = createReport(gradientTemplate('ellipse'), { rows: [{}] })
    const backend = new SvgBackend({ background: null })
    render(doc, backend)
    const svg = backend.getPages()[0]!
    expect(svg).toContain('<radialGradient')
    expect(svg).toContain('<path d=')
  })

  it('routes rectangle gradients through Canvas createLinearGradient', () => {
    const gradient = { addColorStop: vi.fn() }
    const ctx = createMockCanvasContext(gradient)
    const page: RenderPage = {
      width: 100,
      height: 100,
      children: [{
        type: 'rect',
        x: 10,
        y: 20,
        width: 30,
        height: 40,
        fill: {
          type: 'linear-gradient',
          x1: 10,
          y1: 20,
          x2: 40,
          y2: 20,
          stops: [
            { offset: 0, color: '#ff0000' },
            { offset: 1, color: '#0000ff' },
          ],
        },
      }],
    }

    const backend = new CanvasBackend(ctx, { background: null })
    renderPage(page, backend)

    expect(ctx.createLinearGradient).toHaveBeenCalledWith(10, 20, 40, 20)
    expect(gradient.addColorStop).toHaveBeenCalledWith(0, '#ff0000')
    expect(gradient.addColorStop).toHaveBeenCalledWith(1, '#0000ff')
  })
})

function gradientTemplate(kind: 'rectangle' | 'ellipse'): ReportTemplate {
  return {
    page: { width: 100, height: 100, margins: { top: 0, bottom: 0, left: 0, right: 0 } },
    bands: {
      details: [{
        height: 100,
        elements: [{
          type: kind,
          x: 10,
          y: 20,
          width: 30,
          height: 40,
          fill: kind === 'rectangle'
            ? {
                type: 'linearGradient',
                stops: [
                  { offset: 0, color: '#ff0000' },
                  { offset: 1, color: '#0000ff' },
                ],
              }
            : {
                type: 'radialGradient',
                stops: [
                  { offset: 0, color: '#ff0000' },
                  { offset: 1, color: '#0000ff' },
                ],
              },
        }],
      }],
    },
  }
}

function createMockCanvasContext(gradient: { addColorStop: ReturnType<typeof vi.fn> }) {
  const calls: [string, ...unknown[]][] = []
  return {
    canvas: { width: 0, height: 0, style: { width: '', height: '' } },
    _calls: calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    globalAlpha: 1,
    setTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    rect: vi.fn(),
    ellipse: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
  }
}
