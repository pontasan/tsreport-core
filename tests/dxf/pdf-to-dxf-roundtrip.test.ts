import { describe, expect, it } from 'vitest'
import {
  DxfBackend,
  PdfBackend,
  PdfImporter,
  createDxf,
  createReport,
  createStep,
  dxfBounds,
  dxfFromImportedPage,
  dxfHatch,
  dxfLayouts,
  dxfLightweightPolyline,
  dxfMesh,
  dxfPrimitive,
  dxfRecords,
  dxfSpline,
  dxfTextEntity,
  dxfToPdf,
  encodeStepToU3d,
  extractStepModel,
  pdfToDxf,
  pdfToDxfBytes,
  pdfToDxfWithAssets,
  readDxf,
  render,
  renderPage,
  renderToDxf,
  renderToDxfBytes,
  type DxfRecord,
  type ReportTemplate,
} from '../../src/index.js'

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

function collectLayerNames(doc: ReturnType<typeof createDxf>): string[] {
  return dxfRecords(doc, 'TABLES')
    .filter((r: DxfRecord) => r.type === 'LAYER')
    .map((r: DxfRecord) => String(r.groups.find(g => g.code === 2)?.value ?? ''))
}

describe('PDF / RenderDocument -> DXF analytical conversion and bidirectional round-trips', () => {
  it('uses template RGB values for DXF true color and checks intermediate gradient stops', () => {
    const backend = new DxfBackend()
    backend.beginDocument()
    backend.beginPage(100, 100)
    backend.drawLine(0, 0, 1, 1, 1, '#abc8')
    backend.drawLine(0, 1, 1, 2, 1, 'cmyk(0,100,100,0)')
    expect(() => backend.drawPathWithPaints(
      Uint8Array.of(0, 1, 1, 3), Float32Array.of(0, 0, 20, 0, 20, 20),
      { fill: { type: 'linear-gradient', x1: 0, y1: 0, x2: 20, y2: 0, stops: [
        { offset: 0, color: '#000' }, { offset: 0.3, color: 'none' }, { offset: 1, color: '#fff' },
      ] } },
    )).toThrow('Invalid template color')
    backend.endPage()
    backend.endDocument()
    const lines = dxfRecords(backend.toDxfDocument()).filter(record => record.type === 'LINE')
    expect(lines.map(line => line.groups.find(group => group.code === 420)?.value)).toEqual([0xaabbcc, 0xff0000])
  })

  it('converts RenderDocument via DxfBackend / renderToDxf preserving rounded rects, circles, ellipses, splines, gradients, text, images, and multi-page layouts', () => {
    const backend = new DxfBackend({ units: 'mm', multiPage: 'layouts' })
    backend.beginDocument()

    // Page 1
    backend.beginPage(200, 200)
    backend.beginOptionalContent({ name: 'Mechanical', visible: true })
    backend.drawLine(10, 20, 110, 20, 1.5, '#ff0000', [6, 3])
    backend.drawRect(10, 40, 80, 50, { radius: 8, stroke: '#00aa00', fill: '#e0ffe0', strokeWidth: 1 })
    backend.drawEllipse(140, 65, 25, 25, { stroke: '#0000ff', strokeWidth: 1 })
    backend.drawEllipse(140, 130, 30, 15, { stroke: '#aa00aa', fill: '#ffeeff', strokeWidth: 1 })
    // Arbitrary cubic Bezier curve -> degree-3 clamped SPLINE
    backend.drawPath(
      Uint8Array.of(0, 2),
      Float32Array.of(10, 150, 35, 110, 65, 190, 95, 150),
      { stroke: '#224466', strokeWidth: 1.2 },
    )
    // Gradient filled polygon -> HATCH with DxfGradient
    backend.drawPathWithPaints(
      Uint8Array.of(0, 1, 1, 3),
      Float32Array.of(10, 160, 60, 160, 35, 195),
      {
        fill: {
          type: 'linear-gradient',
          x1: 10,
          y1: 160,
          x2: 60,
          y2: 195,
          stops: [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff' }],
        },
      },
    )
    backend.drawText(15, 35, 'SPEC-01', 'Helvetica', 10, '#112233')
    backend.drawText(15, 100, 'LineA\nLineB', 'Helvetica', 9, '#000000')
    backend.drawImageData(120, 160, 30, 30, TINY_PNG, 'image/png')
    backend.endOptionalContent()
    backend.endPage()

    // Page 2
    backend.beginPage(200, 200)
    backend.drawEllipse(100, 100, 40, 40, { stroke: '#ff6600', strokeWidth: 2 })
    backend.drawText(75, 100, 'PAGE-2', 'Courier', 12, '#000000')
    backend.endPage()

    backend.endDocument()

    const doc = backend.toDxfDocument()
    const entities = dxfRecords(doc)
    expect(collectLayerNames(doc)).toContain('Mechanical')

    // Analytical primitives check
    expect(entities.some(r => r.type === 'LINE')).toBe(true)
    const circles = entities.filter(r => r.type === 'CIRCLE').map(r => dxfPrimitive(r))
    expect(circles).toHaveLength(2)
    if (circles[0]?.type === 'CIRCLE') {
      expect(circles[0].radius).toBeCloseTo((25 * 25.4) / 72, 4)
    }

    const ellipses = entities.filter(r => r.type === 'ELLIPSE').map(r => dxfPrimitive(r))
    expect(ellipses).toHaveLength(1)
    if (ellipses[0]?.type === 'ELLIPSE') {
      expect(ellipses[0].ratio).toBeCloseTo(0.5, 4)
    }

    // Rounded rectangle has analytical bulge arcs on LWPOLYLINE
    const lwPolys = entities.filter(r => r.type === 'LWPOLYLINE').map(r => dxfLightweightPolyline(r))
    expect(lwPolys.some(lw => lw.closed && lw.vertices.some(v => Math.abs(Math.abs(v.bulge ?? 0) - (Math.SQRT2 - 1)) < 1e-6))).toBe(true)

    // Arbitrary cubic Bezier became exact degree-3 clamped SPLINE
    const splines = entities.filter(r => r.type === 'SPLINE').map(r => dxfSpline(r))
    expect(splines).toHaveLength(1)
    expect(splines[0]!.degree).toBe(3)
    expect(splines[0]!.controlPoints).toHaveLength(4)

    // Gradient HATCH preserved
    const hatches = entities.filter(r => r.type === 'HATCH').map(r => dxfHatch(r))
    expect(hatches.some(h => h.gradient?.name === 'LINEAR')).toBe(true)

    // Single-line TEXT, multi-line MTEXT, and IMAGE + IMAGEDEF preserved
    expect(entities.some(r => r.type === 'TEXT' && dxfTextEntity(r).text === 'SPEC-01')).toBe(true)
    expect(entities.some(r => r.type === 'MTEXT')).toBe(true)
    expect(entities.some(r => r.type === 'IMAGE')).toBe(true)
    expect(Object.keys(backend.getExtractedImages())).toHaveLength(1)

    // Multi-page layouts created
    const layouts = dxfLayouts(doc).filter(l => l.layout.name.toUpperCase() !== 'MODEL')
    expect(layouts.map(l => l.layout.name)).toEqual(['Page1', 'Page2'])

    // Verify binary DXF round-trip of generated document
    const bin = readDxf(backend.toUint8Array())
    expect(dxfRecords(bin).length).toBe(entities.length)
  })

  it('converts PDF (including layers, rotated ellipses, splines, text, images, and 3D U3D annotations) to DXF via pdfToDxf', () => {
    const stepModel = extractStepModel(createStep({
      shapes: [{ type: 'box', width: 20, depth: 15, height: 10 }],
    }))
    const u3dBytes = encodeStepToU3d(stepModel)

    const pdfBackend = new PdfBackend({
      fonts: {},
      standardFonts: { Helvetica: 'Helvetica' },
      annotations: [
        {
          subtype: '3D',
          pageIndex: 0,
          x: 20,
          y: 120,
          width: 60,
          height: 60,
          format: 'U3D',
          data: u3dBytes,
          name: 'SolidBox3D',
          viewName: 'DefaultView',
          activateOnPageOpen: true,
        },
      ],
    })
    pdfBackend.beginDocument()
    pdfBackend.setImages({ chip: TINY_PNG })
    pdfBackend.beginPage(300, 300)
    pdfBackend.beginOptionalContent({ id: 'oc_cad', name: 'CAD_Annotations', visible: true })
    pdfBackend.drawLine(20, 30, 180, 30, 1, '#cc0000')
    pdfBackend.drawEllipse(100, 100, 40, 40, { stroke: '#0044cc', strokeWidth: 1.5 })
    pdfBackend.save()
    pdfBackend.translate(200, 120)
    pdfBackend.rotate(30)
    pdfBackend.drawEllipse(0, 0, 36, 18, { stroke: '#008844', strokeWidth: 1 })
    pdfBackend.restore()
    pdfBackend.drawPath(
      Uint8Array.of(0, 2),
      Float32Array.of(20, 220, 60, 180, 110, 260, 160, 220),
      { stroke: '#6600cc', strokeWidth: 1 },
    )
    pdfBackend.drawRect(190, 200, 70, 50, { fill: '#ddeeff', stroke: '#336699', strokeWidth: 1 })
    pdfBackend.drawText(25, 275, 'PDF-VECTOR-TEXT', 'Helvetica', 12, '#111111')
    pdfBackend.drawImage(220, 20, 40, 40, 'chip')
    pdfBackend.endOptionalContent()

    pdfBackend.endPage()
    pdfBackend.endDocument()
    const pdfBytes = pdfBackend.toUint8Array()

    const result = pdfToDxfWithAssets(pdfBytes, { units: 'pt' })
    const recs = dxfRecords(result.document)

    // Layer from PDF Optional Content Group
    expect(collectLayerNames(result.document)).toContain('CAD_Annotations')

    // Analytical CIRCLE recovered from PDF 4-Bezier path with exact pt coordinates!
    const circleRec = recs.find(r => r.type === 'CIRCLE')
    expect(circleRec).toBeDefined()
    const circle = dxfPrimitive(circleRec!)
    expect(circle.type).toBe('CIRCLE')
    if (circle.type === 'CIRCLE') {
      expect(circle.center[0]).toBeCloseTo(100, 2)
      expect(circle.center[1]).toBeCloseTo(300 - 100, 2)
      expect(circle.radius).toBeCloseTo(40, 2)
    }

    // Rotated analytical ELLIPSE recovered from transformed PDF 4-Bezier path!
    const ellipseRec = recs.find(r => r.type === 'ELLIPSE')
    expect(ellipseRec).toBeDefined()
    const ellipse = dxfPrimitive(ellipseRec!)
    expect(ellipse.type).toBe('ELLIPSE')
    if (ellipse.type === 'ELLIPSE') {
      expect(ellipse.center[0]).toBeCloseTo(200, 2)
      expect(ellipse.center[1]).toBeCloseTo(300 - 120, 2)
      expect(ellipse.ratio).toBeCloseTo(0.5, 2)
      // Major axis is 180-degree symmetric; 30 deg CW in top-down Y maps to -30 / +150 deg in Y-up WCS.
      const rawDeg = (Math.atan2(ellipse.majorAxis[1], ellipse.majorAxis[0]) * 180) / Math.PI
      const mod180 = ((rawDeg % 180) + 180) % 180
      expect(mod180).toBeCloseTo(150, 2)
    }

    // Cubic Bezier -> SPLINE, filled rect -> HATCH + LWPOLYLINE, TEXT, IMAGE, and 3D U3D -> MESH!
    expect(recs.some(r => r.type === 'SPLINE')).toBe(true)
    expect(recs.some(r => r.type === 'HATCH')).toBe(true)
    expect(recs.some(r => r.type === 'LWPOLYLINE')).toBe(true)
    expect(recs.some(r => r.type === 'IMAGE')).toBe(true)
    expect(Object.keys(result.images).length).toBe(1)

    const meshRec = recs.find(r => r.type === 'MESH')
    expect(meshRec).toBeDefined()
    const mesh = dxfMesh(meshRec!)
    expect(mesh.vertices.length).toBeGreaterThanOrEqual(8)
    expect(mesh.faces.length).toBeGreaterThanOrEqual(12)

    const textStrings = recs.filter(r => r.type === 'TEXT' || r.type === 'MTEXT').map(r => dxfTextEntity(r).text)
    expect(textStrings.some(t => t.includes('PDF-VECTOR-TEXT'))).toBe(true)

    // Also verify dxfFromImportedPage & pdfToDxfBytes
    const singleImported = PdfImporter.open(pdfBytes).importPage(0)
    const fromImported = dxfFromImportedPage(singleImported)
    expect(dxfRecords(fromImported).some(r => r.type === 'CIRCLE')).toBe(true)
    expect(dxfRecords(readDxf(pdfToDxfBytes(pdfBytes, { format: 'binary' }))).some(r => r.type === 'CIRCLE')).toBe(true)
  })

  it('round-trips DXF -> PDF -> DXF and PDF -> DXF -> PDF preserving analytical shapes, layers, and Unicode text', () => {
    // 1. DXF -> PDF -> DXF
    const sourceDxf = createDxf({
      units: 4,
      layers: [
        { name: 'Frame', color: 1 },
        { name: 'Features', color: 5 },
      ],
      entities: [
        { type: 'LINE', layer: 'Frame', start: [0, 0, 0], end: [100, 0, 0] },
        { type: 'LWPOLYLINE', layer: 'Frame', closed: true, vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }, { x: 0, y: 80 }] },
        { type: 'CIRCLE', layer: 'Features', center: [35, 40, 0], radius: 15 },
        { type: 'ELLIPSE', layer: 'Features', center: [75, 40, 0], majorAxis: [18, 0, 0], ratio: 0.6 },
        { type: 'HATCH', layer: 'Features', solid: true, name: 'SOLID', paths: [{ flags: 1, closed: true, vertices: [{ x: 10, y: 60 }, { x: 25, y: 60 }, { x: 25, y: 72 }, { x: 10, y: 72 }] }] },
        { type: 'TEXT', layer: 'Frame', text: '平面図-A1', position: [10, 8, 0], height: 5 },
      ],
    })

    const midPdf = dxfToPdf(sourceDxf, {
      background: '',
      emitOptionalContent: true,
    })
    const roundDxf = pdfToDxf(midPdf, { units: 'mm' })
    const roundRecs = dxfRecords(roundDxf)

    const layers = collectLayerNames(roundDxf)
    expect(layers).toContain('Frame')
    expect(layers).toContain('Features')
    expect(roundRecs.some(r => r.type === 'LINE')).toBe(true)
    expect(roundRecs.some(r => r.type === 'LWPOLYLINE')).toBe(true)
    expect(roundRecs.some(r => r.type === 'CIRCLE')).toBe(true)
    expect(roundRecs.some(r => r.type === 'ELLIPSE')).toBe(true)
    expect(roundRecs.some(r => r.type === 'HATCH')).toBe(true)
    expect(roundRecs.filter(r => r.type === 'TEXT').map(r => dxfTextEntity(r).text)).toContain('平面図-A1')
    expect(dxfBounds(roundDxf).empty).toBe(false)

    // 2. Report / PDF -> DXF -> PDF
    const template: ReportTemplate = {
      page: { width: 400, height: 300, margin: { top: 20, right: 20, bottom: 20, left: 20 } },
      bands: {
        title: {
          height: 220,
          elements: [
            { type: 'rectangle', x: 10, y: 10, width: 340, height: 180, stroke: '#222222', strokeWidth: 1.5, fill: '#f4f8ff' },
            { type: 'ellipse', x: 40, y: 40, width: 80, height: 80, stroke: '#cc0000', strokeWidth: 2 },
            { type: 'line', x: 150, y: 80, width: 160, height: 0, lineColor: '#0066cc', lineWidth: 1.5, lineStyle: 'dashed' },
          ],
        },
      },
    }
    const reportDoc = createReport(template, { rows: [{}] })
    const dxfBytesFromReport = renderToDxfBytes(reportDoc, { units: 'mm' })
    const finalPdf = dxfToPdf(dxfBytesFromReport)
    const reimported = PdfImporter.open(finalPdf)
    expect(reimported.pageCount).toBe(1)
    expect(reimported.importPage(0).elements.length).toBeGreaterThanOrEqual(4)
  })

  it('preserves disjoint outer loops, holes, and nonzero vs evenodd winding in compound HATCH conversion', () => {
    const backend = new DxfBackend({ units: 'pt' })
    // Verify renderPage works cleanly on a fresh DxfBackend even without beginDocument()/endDocument()
    renderPage({
      width: 300,
      height: 200,
      children: [
        {
          // Two disjoint outer squares [10..50] and [80..120] in a single path -> both must get External flag (1)!
          type: 'path',
          commands: Uint8Array.of(0, 1, 1, 1, 3, 0, 1, 1, 1, 3),
          coords: Float32Array.of(
            10, 10, 50, 10, 50, 50, 10, 50,
            80, 10, 120, 10, 120, 50, 80, 50,
          ),
          fill: '#cc3300',
        },
        {
          // Two concentric CW squares: under nonzero, inner same-winding ring is redundant (1 outer loop);
          // under evenodd, inner ring punches a hole (2 loops: flags 1 and 0).
          type: 'path',
          commands: Uint8Array.of(0, 1, 1, 1, 3, 0, 1, 1, 1, 3),
          coords: Float32Array.of(
            10, 80, 90, 80, 90, 160, 10, 160,
            30, 100, 70, 100, 70, 140, 30, 140,
          ),
          fill: '#0066cc',
          fillRule: 'nonzero',
        },
        {
          type: 'path',
          commands: Uint8Array.of(0, 1, 1, 1, 3, 0, 1, 1, 1, 3),
          coords: Float32Array.of(
            130, 80, 210, 80, 210, 160, 130, 160,
            150, 100, 190, 100, 190, 140, 150, 140,
          ),
          fill: '#00aa55',
          fillRule: 'evenodd',
        },
      ],
    }, backend)

    const dxfDoc = backend.toDxfDocument()
    const hatches = dxfRecords(dxfDoc).filter(r => r.type === 'HATCH').map(r => dxfHatch(r))
    expect(hatches).toHaveLength(3)

    // 1. Disjoint outer squares: 2 paths, BOTH flagged External (bit 0 = 1)
    expect(hatches[0]!.paths).toHaveLength(2)
    expect(hatches[0]!.paths.map(p => (p.flags ?? 0) & 1)).toEqual([1, 1])

    // 2. Same-winding concentric squares under 'nonzero': redundant inner loop pruned -> 1 solid outer path
    expect(hatches[1]!.paths).toHaveLength(1)
    expect((hatches[1]!.paths[0]!.flags ?? 0) & 1).toBe(1)

    // 3. Same-winding concentric squares under 'evenodd': outer (bit 0 = 1) + hole (bit 0 = 0)
    expect(hatches[2]!.paths).toHaveLength(2)
    expect(hatches[2]!.paths.map(p => (p.flags ?? 0) & 1)).toEqual([1, 0])
  })

  it('round-trips 90/180/270 rotated PDF text and oblique/slanted DXF TEXT (DXF -> PDF -> DXF) with exact angles', () => {
    // 1. Oblique & rotated DXF TEXT -> PDF -> DXF
    const obliqueDxf = createDxf({
      units: 4,
      entities: [
        {
          type: 'TEXT',
          text: 'OBLIQUE-CAD',
          position: [20, 30, 0],
          height: 8,
          rotation: 14,
          oblique: 15,
          widthFactor: 1.2,
        },
      ],
    })
    const pdfFromOblique = dxfToPdf(obliqueDxf, { background: '', scale: 2, width: 300, height: 200 })
    const backDxf = pdfToDxf(pdfFromOblique, { units: 'pt' })
    const textRec = dxfRecords(backDxf).find(r => r.type === 'TEXT')
    expect(textRec).toBeDefined()
    const te = dxfTextEntity(textRec!)
    expect(te.type).toBe('TEXT')
    if (te.type === 'TEXT') {
      expect(te.text).toBe('OBLIQUE-CAD')
      expect(te.rotation ?? 0).toBeCloseTo(14, 1)
      expect(te.oblique ?? 0).toBeCloseTo(15, 1)
      expect(te.widthFactor ?? 1).toBeCloseTo(1.2, 2)
    }

    // 2. 90, 180, and 270 degree rotated text in PDF -> DXF
    const pb = new PdfBackend({ fonts: {}, standardFonts: { Helvetica: 'Helvetica' } })
    pb.beginDocument()
    pb.beginPage(300, 300)
    for (const [deg, label, px, py] of [[90, 'ROT90', 60, 150], [180, 'ROT180', 150, 150], [270, 'ROT270', 240, 150]] as const) {
      pb.save()
      pb.translate(px, py)
      pb.rotate(-deg)
      pb.drawText(0, 0, label, 'Helvetica', 12, '#000000', { baselineOffset: 12 })
      pb.restore()
    }
    pb.endPage()
    pb.endDocument()

    const rotDxf = pdfToDxf(pb.toUint8Array(), { units: 'pt' })
    const rotTexts = dxfRecords(rotDxf)
      .filter(r => r.type === 'TEXT')
      .map(r => dxfTextEntity(r))
      .filter((t): t is Extract<typeof t, { type: 'TEXT' }> => t.type === 'TEXT')

    const t90 = rotTexts.find(t => t.text === 'ROT90')!
    const t180 = rotTexts.find(t => t.text === 'ROT180')!
    const t270 = rotTexts.find(t => t.text === 'ROT270')!
    expect(t90).toBeDefined()
    expect(t180).toBeDefined()
    expect(t270).toBeDefined()
    expect(t90.rotation ?? 0).toBeCloseTo(90, 1)
    expect(Math.abs(Math.abs(t180.rotation ?? 0) - 180)).toBeLessThan(0.5)
    expect(((t270.rotation ?? 0) + 360) % 360).toBeCloseTo(270, 1)
  })
})
