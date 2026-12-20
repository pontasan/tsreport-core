import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CanvasBackend,
  PdfBackend,
  PdfImporter,
  SvgBackend,
  createDxf,
  createReport,
  createSatPrism,
  detectImageFormat,
  dxfBounds,
  dxfSatStorage,
  dxfToPdf,
  dxfToSvg,
  dxfToSvgPages,
  getDxfIntrinsicSize,
  getImageDimensions,
  render,
  renderDxf,
  renderDxfToDocument,
  renderDxfToNodes,
  renderDxfToPage,
  renderPage,
  writeDxf,
  readDxf,
  setDxfVariable,
  dxfHandles,
  type DxfRecord,
  type RenderGroup,
  type ReportTemplate,
} from '../../src/index.js'

// Minimal valid 1x1 red PNG
const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
])

interface RecordedCanvasCall {
  op: string
  args: unknown[]
}

function createMockCanvas2DContext(width = 800, height = 600): {
  ctx: Record<string, unknown>
  calls: RecordedCanvasCall[]
} {
  const calls: RecordedCanvasCall[] = []
  const rec = (op: string) => (...args: unknown[]) => {
    calls.push({ op, args })
  }
  const gradientStub = { addColorStop: rec('addColorStop') }
  const ctx: Record<string, unknown> = {
    canvas: { width, height },
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '10px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: rec('save'),
    restore: rec('restore'),
    scale: rec('scale'),
    rotate: rec('rotate'),
    translate: rec('translate'),
    transform: rec('transform'),
    setTransform: rec('setTransform'),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    beginPath: rec('beginPath'),
    closePath: rec('closePath'),
    moveTo: rec('moveTo'),
    lineTo: rec('lineTo'),
    bezierCurveTo: rec('bezierCurveTo'),
    quadraticCurveTo: rec('quadraticCurveTo'),
    arc: rec('arc'),
    ellipse: rec('ellipse'),
    rect: rec('rect'),
    fill: rec('fill'),
    stroke: rec('stroke'),
    clip: rec('clip'),
    fillRect: rec('fillRect'),
    strokeRect: rec('strokeRect'),
    clearRect: rec('clearRect'),
    fillText: rec('fillText'),
    strokeText: rec('strokeText'),
    measureText: (t: string) => ({ width: t.length * 6 }),
    setLineDash: rec('setLineDash'),
    createLinearGradient: (...args: unknown[]) => {
      calls.push({ op: 'createLinearGradient', args })
      return gradientStub
    },
    createRadialGradient: (...args: unknown[]) => {
      calls.push({ op: 'createRadialGradient', args })
      return gradientStub
    },
    drawImage: rec('drawImage'),
  }
  return { ctx, calls }
}

describe('DXF -> RenderTree / PDF / SVG / Web Canvas rendering pipeline', () => {
  it('renders comprehensive 2D/3D DXF entities, blocks, hatches, dimensions, tables, solids, and images to PDF and SVG', () => {
    const doc = createDxf({
      version: 'AC1024',
      units: 4,
      lineTypes: [
        { name: 'DASHED', description: 'Dashed', elements: [{ length: 5 }, { length: -2.5 }] },
      ],
      layers: [
        { name: 'Walls', color: 1, lineWeight: 35 },
        { name: 'Center', color: 4, lineType: 'DASHED' },
        { name: 'HiddenOff', color: -3 },
        { name: 'NoPlot', color: 2, plot: false },
      ],
      mlineStyles: [
        {
          name: 'DOUBLE',
          flags: 1 | 16 | 256,
          fillColor: 8,
          startAngle: Math.PI / 2,
          endAngle: Math.PI / 2,
          elements: [{ offset: 1, color: 1 }, { offset: -1, color: 5 }],
        },
      ],
      tableStyles: [
        {
          name: 'SCHEDULE',
          style: {
            description: 'Schedule',
            flow: 0,
            flags: 0,
            suppressTitle: false,
            suppressHeader: false,
            horizontalMargin: 1,
            verticalMargin: 1,
            title: { height: 3, alignment: 5 },
            header: { height: 2.5, alignment: 5 },
            data: { height: 2.5, alignment: 4 },
          },
        },
      ],
      definitions: [
        {
          key: 'LOGO',
          definition: {
            type: 'IMAGEDEF',
            file: 'logo.png',
            size: [10, 10],
            pixelSize: [1, 1],
            loaded: true,
            units: 0,
          },
        },
      ],
      blocks: [
        {
          name: 'SYM',
          base: [0, 0, 0],
          entities: [
            { type: 'CIRCLE', center: [0, 0, 0], radius: 4, color: 0 },
            { type: 'ATTDEF', tag: 'CODE', prompt: 'Code?', text: 'DEFAULT', position: [0, -6, 0], height: 2 },
          ],
        },
      ],
      entities: [
        { type: 'POINT', point: [5, 5, 0], layer: 'Walls' },
        { type: 'LINE', start: [0, 0, 0], end: [120, 0, 0], layer: 'Walls' },
        { type: 'LINE', start: [0, 40, 0], end: [120, 40, 0], layer: 'Center' },
        { type: 'LINE', start: [0, -20, 0], end: [120, -20, 0], layer: 'HiddenOff' },
        { type: 'LINE', start: [0, -10, 0], end: [120, -10, 0], layer: 'NoPlot' },
        { type: 'CIRCLE', center: [30, 20, 0], radius: 10, layer: 'Walls' },
        { type: 'ARC', center: [60, 20, 0], radius: 10, startAngle: 0, endAngle: 180, layer: 'Walls' },
        { type: 'ELLIPSE', center: [95, 20, 0], majorAxis: [14, 4, 0], ratio: 0.5, layer: 'Walls' },
        {
          type: 'LWPOLYLINE',
          layer: 'Walls',
          closed: true,
          vertices: [
            { x: 0, y: 50, bulge: 0.4 },
            { x: 30, y: 50 },
            { x: 30, y: 70, startWidth: 0.5, endWidth: 1.5 },
            { x: 0, y: 70 },
          ],
        },
        {
          type: 'SPLINE',
          layer: 'Walls',
          degree: 3,
          knots: [],
          controlPoints: [],
          fitPoints: [[40, 50, 0], [55, 70, 0], [70, 52, 0], [85, 68, 0]],
        },
        {
          type: 'HATCH',
          layer: 'Walls',
          solid: true,
          name: 'SOLID',
          style: 0,
          paths: [
            { flags: 1, closed: true, vertices: [{ x: 95, y: 50 }, { x: 120, y: 50 }, { x: 120, y: 70 }, { x: 95, y: 70 }] },
            { flags: 0, closed: true, vertices: [{ x: 102, y: 55 }, { x: 113, y: 55 }, { x: 113, y: 65 }, { x: 102, y: 65 }] },
          ],
          gradient: {
            active: true,
            name: 'LINEAR',
            angle: 0.5,
            shift: 0,
            singleColor: false,
            tint: 0,
            stops: [{ position: 0, index: 1, rgb: 0xff3300 }, { position: 1, index: 5, rgb: 0x0066ff }],
          },
        },
        {
          type: 'HATCH',
          layer: 'Center',
          solid: false,
          name: 'ANSI31',
          patternType: 1,
          paths: [
            { flags: 1, closed: true, vertices: [{ x: 0, y: 80 }, { x: 25, y: 80 }, { x: 25, y: 100 }, { x: 0, y: 100 }] },
          ],
          pattern: {
            angle: 45,
            scale: 1,
            lines: [{ angle: 45, base: [0, 0], offset: [0, 4], dashes: [] }],
          },
        },
        {
          type: 'INSERT',
          name: 'SYM',
          position: [45, 90, 0],
          color: 5,
          columns: 2,
          rows: 1,
          columnSpacing: 15,
          rowSpacing: 0,
          attributes: [{ tag: 'CODE', text: 'P-101', position: [45, 84, 0], height: 2.5 }],
        },
        {
          type: 'DIMENSION',
          kind: 'linear',
          definition: [120, -8, 0],
          textPosition: [60, -8, 0],
          first: [0, 0, 0],
          second: [120, 0, 0],
          rotation: 0,
        },
        {
          type: 'LEADER',
          vertices: [[30, 30, 0], [38, 38, 0], [48, 38, 0]],
          arrow: true,
        },
        {
          type: 'MLINE',
          style: 'DOUBLE',
          start: [75, 85, 0],
          scale: 1,
          justification: 1,
          vertices: [
            { position: [75, 85, 0], direction: [1, 0, 0], miter: [0, 1, 0], elements: [{ parameters: [] }, { parameters: [] }] },
            { position: [115, 85, 0], direction: [1, 0, 0], miter: [0, 1, 0], elements: [{ parameters: [] }, { parameters: [] }] },
          ],
        },
        {
          type: 'ACAD_TABLE',
          style: 'SCHEDULE',
          position: [0, 130, 0],
          direction: [1, 0, 0],
          rowHeights: [6, 5],
          columnWidths: [25, 25],
          cells: [
            { kind: 'text', text: 'PART SCHEDULE' },
            { kind: 'text', text: '' },
            { kind: 'text', text: 'A-1' },
            { kind: 'text', text: 'QTY 4' },
          ],
        },
        {
          type: 'MESH',
          vertices: [[70, 110, 0], [90, 110, 0], [90, 125, 5], [70, 125, 5]],
          faces: [[0, 1, 2, 3]],
        },
        {
          type: '3DSOLID',
          ...dxfSatStorage(createSatPrism([[52, 110], [64, 110], [64, 122], [52, 122]], [0, 0, 10])),
        },
        {
          type: 'IMAGE',
          definitionKey: 'LOGO',
          position: [100, 110, 0],
          u: [1.5, 0, 0],
          v: [0, 1.5, 0],
          size: [10, 10],
        },
        {
          type: 'TEXT',
          text: 'TITLE %%c50',
          position: [0, 138, 0],
          height: 4,
          trueColor: 0x114488,
        },
        {
          type: 'MTEXT',
          text: '{\\C1;図面ノート}\\PSecond Line',
          position: [55, 140, 0],
          height: 3.5,
          width: 50,
        },
      ],
    })

    const bounds = dxfBounds(doc)
    expect(bounds.empty).toBe(false)
    expect(bounds.max[0]).toBeGreaterThan(115)
    expect(bounds.max[1]).toBeGreaterThan(135)

    const nodes = renderDxfToNodes(doc, { images: { 'logo.png': TINY_PNG } })
    expect(nodes.length).toBeGreaterThan(25)

    const pdfBytes = dxfToPdf(doc, {
      emitOptionalContent: true,
      images: { 'logo.png': TINY_PNG },
    })
    expect(pdfBytes.byteLength).toBeGreaterThan(1000)
    const importer = PdfImporter.open(pdfBytes)
    expect(importer.pageCount).toBe(1)
    const importedPage = importer.importPage(0)
    const countLeafElements = (elems: typeof importedPage.elements): number =>
      elems.reduce((sum, el) => sum + (el.type === 'frame' && el.elements ? countLeafElements(el.elements) : 1), 0)
    expect(countLeafElements(importedPage.elements)).toBeGreaterThan(25)
    expect(importedPage.elements.some(el => el.optionalContent?.name === 'Walls')).toBe(true)
    expect(Object.keys(importedPage.images).length).toBe(1)

    // Verify Unicode ActualText survived PDF generation without external font files
    const flatTexts: string[] = []
    const collectTexts = (elems: typeof importedPage.elements): void => {
      for (const el of elems) {
        if (el.type === 'staticText') flatTexts.push(el.actualText ?? el.text)
        else if (el.type === 'frame' && el.elements) collectTexts(el.elements)
      }
    }
    collectTexts(importedPage.elements)
    expect(flatTexts.some(t => t.includes('TITLE Ø50'))).toBe(true)
    expect(flatTexts.some(t => t.includes('図面ノート'))).toBe(true)
    expect(flatTexts.some(t => t.includes('P-101'))).toBe(true)
    // ATTDEF template default 'DEFAULT' must NOT be rendered inside INSERT!
    expect(flatTexts.some(t => t.includes('DEFAULT'))).toBe(false)

    // Verify SVG Web output
    const svg = dxfToSvg(doc, { images: { 'logo.png': TINY_PNG } })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('linearGradient')
    expect(svg).toContain('stroke-dasharray=')
    expect(svg).toContain('図面ノート')
  })

  it('renders multi-sheet Paper Space LAYOUTs with VIEWPORT projections and per-viewport frozen layers', () => {
    const doc = createDxf({
      version: 'AC1024',
      units: 4,
      layers: [
        { name: 'Geometry', color: 5 },
        { name: 'FrozenInVP', color: 1 },
        { name: 'TitleBlock', color: 7 },
      ],
      entities: [
        { type: 'CIRCLE', layer: 'Geometry', center: [50, 50, 0], radius: 25 },
        { type: 'TEXT', layer: 'FrozenInVP', text: 'FROZEN_SECRET', position: [30, 50, 0], height: 5 },
      ],
      paperLayouts: [
        {
          name: 'Sheet1',
          active: true,
          tabOrder: 1,
          limits: [[0, 0], [297, 210]],
          plot: { units: 1, paperSize: [297, 210], scale: [1, 1] },
          entities: [
            { type: 'VIEWPORT', id: 1, status: 1, center: [148.5, 105, 0], width: 297, height: 210, viewCenter: [148.5, 105], viewHeight: 210 },
            {
              type: 'VIEWPORT',
              id: 2,
              status: 1,
              center: [148.5, 105, 0],
              width: 200,
              height: 150,
              legacy: {
                target: [0, 0, 0],
                direction: [0, 0, 1],
                twistRadians: 0,
                viewHeight: 100,
                viewCenter: [50, 50],
                lens: 50,
                frontClip: 0,
                backClip: 0,
                mode: 0,
                circleZoom: 100,
                fastZoom: 1,
                ucsIcon: 1,
                snap: 0,
                grid: 0,
                snapStyle: 0,
                isoPair: 0,
                snapRadians: 0,
                snapBase: [0, 0],
                snapSpacing: [1, 1],
                gridSpacing: [10, 10],
                hidePlot: 0,
                frozenLayerNames: ['FrozenInVP'],
              },
            },
            { type: 'TEXT', layer: 'TitleBlock', text: 'SHEET-01', position: [220, 15, 0], height: 6 },
          ],
        },
        {
          name: 'Sheet2',
          tabOrder: 2,
          limits: [[0, 0], [297, 210]],
          plot: { units: 1, paperSize: [297, 210], scale: [1, 1] },
          entities: [
            { type: 'VIEWPORT', id: 1, status: 1, center: [148.5, 105, 0], width: 297, height: 210, viewCenter: [148.5, 105], viewHeight: 210 },
            { type: 'TEXT', layer: 'TitleBlock', text: 'SHEET-02', position: [220, 15, 0], height: 6 },
          ],
        },
      ],
    })

    const renderDoc = renderDxfToDocument(doc, { space: 'layouts' })
    expect(renderDoc.pages).toHaveLength(2)

    const svgs = dxfToSvgPages(doc, { space: 'layouts' })
    expect(svgs).toHaveLength(2)
    expect(svgs[0]).toContain('SHEET-01')
    expect(svgs[0]).not.toContain('FROZEN_SECRET')
    expect(svgs[1]).toContain('SHEET-02')
  })

  it('renders DXF drawings on Web CanvasBackend and natively inside ReportTemplate ImageDef across PDF, Canvas, and SVG', () => {
    const dxfDoc = createDxf({
      units: 4,
      entities: [
        { type: 'CIRCLE', center: [50, 50, 0], radius: 30, trueColor: 0x0055cc },
        { type: 'LINE', start: [20, 50, 0], end: [80, 50, 0], trueColor: 0xcc2200 },
        { type: 'TEXT', text: 'WEB-CAD', position: [35, 55, 0], height: 8 },
      ],
    })

    // 1. Direct Web CanvasBackend rendering
    const page = renderDxfToPage(dxfDoc, { width: 400, height: 400 })
    const mock1 = createMockCanvas2DContext(600, 600)
    const canvasBackend = new CanvasBackend(mock1.ctx, { scale: 1.5 })
    renderPage(page, canvasBackend)
    expect(mock1.calls.some(c => c.op === 'bezierCurveTo')).toBe(true)
    expect(mock1.calls.some(c => c.op === 'stroke')).toBe(true)
    expect(mock1.calls.some(c => c.op === 'fillText' && c.args[0] === 'WEB-CAD')).toBe(true)

    // 2. Unified ImageDef asset pipeline (ASCII DXF and Binary DXF)
    const asciiBytes = writeDxf(dxfDoc, { format: 'ascii' })
    const binaryBytes = writeDxf(dxfDoc, { format: 'binary' })
    expect(detectImageFormat(asciiBytes)).toBe('dxf')
    expect(detectImageFormat(binaryBytes)).toBe('dxf')
    expect(getImageDimensions(asciiBytes)).toEqual(getDxfIntrinsicSize(dxfDoc))
    expect(getImageDimensions(binaryBytes)!.width).toBeGreaterThan(50)

    const template: ReportTemplate = {
      page: { width: 595, height: 842, margin: { top: 20, right: 20, bottom: 20, left: 20 } },
      bands: {
        title: {
          height: 300,
          elements: [
            { type: 'image', x: 10, y: 10, width: 240, height: 240, source: 'ascii_plan' },
            { type: 'image', x: 270, y: 10, width: 240, height: 240, source: 'binary_plan' },
          ],
        },
      },
    }
    const reportDoc = createReport(template, {
      rows: [{}],
      images: {
        ascii_plan: asciiBytes,
        binary_plan: binaryBytes,
      },
    })

    // Render report with embedded DXF images to Web SVG
    const svgBackend = new SvgBackend()
    render(reportDoc, svgBackend)
    const reportSvg = svgBackend.getPages()[0]!
    // Both ASCII and Binary DXF images rendered as pure vector paths & text (not <image> raster tags!)
    expect(reportSvg).not.toContain('<image ')
    expect(reportSvg.split('WEB-CAD').length - 1).toBe(2)

    // Render report with embedded DXF images to Web Canvas
    const mock2 = createMockCanvas2DContext(595, 842)
    render(reportDoc, new CanvasBackend(mock2.ctx))
    expect(mock2.calls.filter(c => c.op === 'fillText' && c.args[0] === 'WEB-CAD')).toHaveLength(2)

    // Render report with embedded DXF images to PDF
    const pdfBackend = new PdfBackend({ fonts: {} })
    render(reportDoc, pdfBackend)
    const reportPdf = pdfBackend.toUint8Array()
    const imported = PdfImporter.open(reportPdf).importPage(0)
    expect(Object.keys(imported.images)).toHaveLength(0) // Vector content, zero raster XObjects!

    // Also test direct renderDxf helper onto an open SvgBackend page
    const directSvg = new SvgBackend()
    directSvg.beginDocument()
    directSvg.beginPage(200, 200)
    renderDxf(binaryBytes, directSvg, 10, 10, 180, 180)
    directSvg.endPage()
    directSvg.endDocument()
    expect(directSvg.getPages()[0]).toContain('WEB-CAD')
  })

  it('renders complex linetype inline text, $LWDISPLAY/$CELTSCALE, MLEADER block content, semi-transparent text BBoxes, async CanvasBackend.renderPage, and detectImageFormat guards', async () => {
    // 1. Complex linetype inline text ("GAS"), $LWDISPLAY=false, $CELTSCALE, MLEADER block content, and semi-transparent text
    const baseDoc = createDxf({
      version: 'AC1024',
      units: 4,
      textStyles: [
        { name: 'STANDARD', flags: 0, fixedHeight: 0, widthFactor: 1, oblique: 0, generation: 0, lastHeight: 2.5, font: 'txt' },
      ],
      layers: [
        { name: 'ThickLayer', color: 1, lineWeight: 100 },
        { name: 'GasPipe', color: 3 },
      ],
      blocks: [
        {
          name: 'TAG_BUBBLE',
          base: [0, 0, 0],
          entities: [
            { type: 'CIRCLE', center: [0, 0, 0], radius: 5 },
          ],
        },
      ],
      entities: [
        { type: 'LINE', layer: 'ThickLayer', start: [0, 0, 0], end: [120, 0, 0] },
        {
          type: 'TEXT',
          text: 'ALPHA-SEMI',
          position: [60, 25, 0],
          alignment: [60, 25, 0],
          horizontal: 1,
          height: 6,
          rotation: 20,
        },
        {
          type: 'MTEXT',
          text: 'SEMI-MTEXT\\PLINE2',
          position: [60, 45, 0],
          height: 5,
          rotation: 0.3,
          attachment: 5,
        },
      ],
    })

    // Discover TAG_BUBBLE BLOCK_RECORD handle from a seed drawing
    const seedDoc = createDxf({
      version: 'AC1024',
      blocks: [
        {
          name: 'TAG_BUBBLE',
          base: [0, 0, 0],
          entities: [{ type: 'CIRCLE', center: [0, 0, 0], radius: 4 }],
        },
      ],
      entities: [],
    })
    const seedBlockEntry = Array.from(dxfHandles(seedDoc).entries()).find(
      ([, r]: [string, DxfRecord]) => r.type === 'BLOCK_RECORD' && String(r.groups.find(g => g.code === 2)?.value ?? '').toUpperCase() === 'TAG_BUBBLE',
    )

    const gasDoc = createDxf({
      version: 'AC1024',
      units: 4,
      textStyles: [
        { name: 'GASSTYLE', flags: 0, fixedHeight: 2, widthFactor: 1, oblique: 0, generation: 0, lastHeight: 2, font: 'txt' },
      ],
      lineTypes: [
        {
          name: 'GAS_LINE',
          description: 'Gas line ----GAS----',
          elements: [
            { length: 12 },
            { length: -4, flags: 2, style: 'GASSTYLE', scale: 1, rotation: 0, offsetX: -1, offsetY: -0.5, text: 'GAS' },
            { length: -4 },
          ],
        },
      ],
      blocks: [
        {
          name: 'TAG_BUBBLE',
          base: [0, 0, 0],
          entities: [{ type: 'CIRCLE', center: [0, 0, 0], radius: 4 }],
        },
      ],
      entities: [
        { type: 'LINE', start: [0, 0, 0], end: [120, 0, 0], lineType: 'GAS_LINE', lineWeight: 120 },
        {
          type: 'MLEADER',
          context: {
            scale: 1,
            leaders: [{
              index: 0,
              hasLastPoint: true,
              lastPoint: [30, 30, 0],
              hasDogleg: true,
              dogleg: [1, 0, 0],
              doglegLength: 5,
              lines: [{ vertices: [[10, 10, 0]], index: 0 }],
            }],
            block: {
              handle: seedBlockEntry ? seedBlockEntry[0] : '20',
              position: [35, 30, 0],
              scale: [1, 1, 1],
              rotation: 0,
            },
          },
          properties: {
            contentType: 1,
          },
        },
      ],
    })
    const gasBlockEntry = Array.from(dxfHandles(gasDoc).entries()).find(
      ([, r]: [string, DxfRecord]) => r.type === 'BLOCK_RECORD' && String(r.groups.find(g => g.code === 2)?.value ?? '').toUpperCase() === 'TAG_BUBBLE',
    )
    for (const g of gasDoc.groups) {
      if (g.code === 341 && gasBlockEntry) g.value = gasBlockEntry[0]
    }

    const gasSvg = dxfToSvg(gasDoc)
    expect(gasSvg).toContain('GAS')
    // MLEADER block content TAG_BUBBLE circle rendered as cubic Bezier path
    expect(gasSvg).toMatch(/\dC\d[^"]*Z"/)

    // $LWDISPLAY = false disables physical lineweight scaling by default
    setDxfVariable(gasDoc, '$LWDISPLAY', false)
    const hairlineNodes = renderDxfToNodes(gasDoc)
    const firstPath = hairlineNodes.find(n => n.type === 'path' && n.stroke !== undefined)
    expect(firstPath && firstPath.type === 'path' ? firstPath.strokeWidth : 0).toBeCloseTo(0.35, 3)

    // Semi-transparent rotated TEXT / MTEXT groups must have positive width & height and non-negative child coords
    for (let i = 0; i < baseDoc.groups.length; i++) {
      const g = baseDoc.groups[i]!
      if (g.code === 0 && (g.value === 'TEXT' || g.value === 'MTEXT')) {
        // Insert 440 transparency (50% = 0x0200007f) inside AcDbEntity
        const entIdx = baseDoc.groups.findIndex((x, idx) => idx > i && x.code === 100 && x.value === 'AcDbEntity')
        if (entIdx >= 0) {
          baseDoc.groups.splice(entIdx + 1, 0, { code: 440, value: 0x0200007f })
        }
      }
    }
    const semiNodes = renderDxfToNodes(baseDoc)
    const semiGroups = semiNodes.filter((n): n is RenderGroup => n.type === 'group' && (n.opacity ?? 1) < 1)
    expect(semiGroups.length).toBeGreaterThanOrEqual(2)
    for (const grp of semiGroups) {
      expect(grp.width).toBeGreaterThan(1)
      expect(grp.height).toBeGreaterThan(1)
      for (const ch of grp.children) {
        if (ch.type === 'text') {
          expect(ch.x).toBeGreaterThanOrEqual(0)
          expect(ch.y).toBeGreaterThanOrEqual(0)
        }
      }
    }

    const semiPdf = dxfToPdf(baseDoc)
    expect(PdfImporter.open(semiPdf).pageCount).toBe(1)
    const semiSvg = dxfToSvg(baseDoc)
    expect(semiSvg).toContain('ALPHA-SEMI')
    expect(semiSvg).toContain('SEMI-MTEXT')

    // 2. Async CanvasBackend.renderPage (used by tsreport-react) + drawImageAffine on DXF image resource
    setDxfVariable(gasDoc, '$LWDISPLAY', true)
    const dxfBytes = writeDxf(gasDoc, { format: 'binary' })
    const asyncMock = createMockCanvas2DContext(500, 400)
    await CanvasBackend.renderPage(
      {
        width: 400,
        height: 300,
        children: [
          {
            type: 'image',
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            imageId: 'affine_cad',
            affineTransform: [240, 20, -15, 180, 40, 30],
          },
        ],
      },
      asyncMock.ctx as never,
      { images: { affine_cad: dxfBytes } },
    )
    expect(asyncMock.calls.some(c => c.op === 'fillText' && c.args[0] === 'GAS')).toBe(true)
    expect(asyncMock.calls.some(c => c.op === 'bezierCurveTo')).toBe(true)

    // 3. detectImageFormat positive & negative guards
    expect(detectImageFormat(new TextEncoder().encode('0\nEOF\n'))).toBe('dxf')
    expect(detectImageFormat(new TextEncoder().encode('0\nLINE\n8\n0\n10\n0\n20\n0\n11\n5\n21\n5\n0\nEOF\n'))).toBe('dxf')
    expect(detectImageFormat(new TextEncoder().encode('0\nTEXT\nhello world\n'))).toBe('unknown')
    expect(detectImageFormat(new TextEncoder().encode('0\nEOF\ntrailing garbage\n'))).toBe('unknown')
    expect(detectImageFormat(new TextEncoder().encode('0,1,2,3\n4,5,6,7\n'))).toBe('unknown')
    expect(detectImageFormat(new TextEncoder().encode('{"a": 0}'))).toBe('unknown')
  })

  it('renders all readable real-world public corpus DXF fixtures (model, layouts, SVG, and PDF) when available', () => {
    const fixturesDir = resolve(__dirname, '../../../tsreport-ai/out/dxf/fixtures')
    if (!existsSync(fixturesDir)) return
    let renderedCount = 0
    for (let index = 0; index < 306; index++) {
      const p = resolve(fixturesDir, `${index}.dxf`)
      if (!existsSync(p)) continue
      const raw = new Uint8Array(readFileSync(p))
      // Skip intentionally malformed diagnostic inputs pinned by dxf.mjs (171, 275, 301)
      if (index === 171 || index === 275 || index === 301) continue
      expect(detectImageFormat(raw)).toBe('dxf')
      const doc = readDxf(raw)
      const modelDoc = renderDxfToDocument(doc, { space: 'model' })
      expect(modelDoc.pages.length).toBeGreaterThanOrEqual(1)
      const layoutDoc = renderDxfToDocument(doc, { space: 'layouts' })
      expect(layoutDoc.pages.length).toBeGreaterThanOrEqual(1)
      const svg = dxfToSvg(doc)
      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg.includes('NaN')).toBe(false)
      const pdf = dxfToPdf(doc)
      expect(pdf.subarray(0, 5)).toEqual(new TextEncoder().encode('%PDF-'))
      renderedCount++
    }
    expect(renderedCount).toBe(303)
  })
})
