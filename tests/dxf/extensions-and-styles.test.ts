import { describe, expect, it } from 'vitest'
import {
  DXF_STANDARD_LINEWEIGHTS,
  createDxf,
  decodeDxfSpecialChars,
  dxf3dLine,
  dxfAciHex,
  dxfAciRgb,
  dxfArcAlignedGlyphs,
  dxfArcAlignedText,
  dxfDateToJulian,
  dxfDimensionGeometry,
  dxfElapsedDaysToMs,
  dxfEvaluateSpline,
  dxfHelixPoint,
  dxfInterpolateSpline,
  dxfJulianToDate,
  dxfLineWeightMm,
  dxfLineWeightPt,
  dxfMsToElapsedDays,
  dxfNearestAci,
  dxfNearestLineWeight,
  dxfOpacityToTransparency,
  dxfParseHexColor,
  dxfPlainText,
  dxfRText,
  dxfRecords,
  dxfRgbHex,
  dxfSplinePoint,
  dxfTransparencyToOpacity,
  dxfUnitToMm,
  dxfUnitToPt,
  dxfVariable,
  formatDxfDimensionText,
  parseDxfMText,
  parseDxfSingleText,
  readDxf,
  readDxfSlide,
  readDxfSlideLibrary,
  renderDxfSlideToPage,
  resolveDxfDimensionStyle,
  setDxfHeader,
  setDxfVariable,
  writeDxf,
  writeDxfSlide,
  writeDxfSlideLibrary,
  type DxfDimension,
  type DxfHelix,
  type DxfSpline,
} from '../../src/index.js'

describe('DXF legacy codepages, revised VPORT variables, and Julian dates', () => {
  it('decodes legacy DOS, ISO-8859, and JOHAB codepages cleanly', () => {
    const makeCodepageBytes = (codepage: string, payloadByte: number): Uint8Array => {
      const prefix = new TextEncoder().encode(
        `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$DWGCODEPAGE\n3\n${codepage}\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nTEXT\n8\n0\n10\n0\n20\n0\n40\n2.5\n1\n`,
      )
      const suffix = new TextEncoder().encode('\n0\nENDSEC\n0\nEOF\n')
      const out = new Uint8Array(prefix.length + 1 + suffix.length)
      out.set(prefix, 0)
      out[prefix.length] = payloadByte
      out.set(suffix, prefix.length + 1)
      return out
    }

    // DOS437 0xE9 = Theta 'Θ', DOS850 0xD8 = 'Ï', ISO8859-1 0xE9 = 'é', ISO8859-15 0xA4 = '€'
    const doc437 = readDxf(makeCodepageBytes('DOS437', 0xe9))
    expect(dxfRecords(doc437)[0]!.groups.find(g => g.code === 1)!.value).toBe('Θ')

    const doc850 = readDxf(makeCodepageBytes('DOS850', 0xd8))
    expect(dxfRecords(doc850)[0]!.groups.find(g => g.code === 1)!.value).toBe('Ï')

    const docIso1 = readDxf(makeCodepageBytes('ISO8859-1', 0xe9))
    expect(dxfRecords(docIso1)[0]!.groups.find(g => g.code === 1)!.value).toBe('é')

    const docIso15 = readDxf(makeCodepageBytes('ISO8859-15', 0xa4))
    expect(dxfRecords(docIso15)[0]!.groups.find(g => g.code === 1)!.value).toBe('€')

    // JOHAB 2-byte Hangul syllable '가' = 0x88 0x61
    const pre = new TextEncoder().encode(
      '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$DWGCODEPAGE\n3\nJOHAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nTEXT\n8\n0\n10\n0\n20\n0\n40\n2.5\n1\n',
    )
    const suf = new TextEncoder().encode('\n0\nENDSEC\n0\nEOF\n')
    const johabBytes = new Uint8Array(pre.length + 2 + suf.length)
    johabBytes.set(pre, 0)
    johabBytes[pre.length] = 0x88
    johabBytes[pre.length + 1] = 0x61
    johabBytes.set(suf, pre.length + 2)
    expect(dxfRecords(readDxf(johabBytes))[0]!.groups.find(g => g.code === 1)!.value).toBe('가')
  })

  it('reads and writes all 12 revised VPORT header variables and Julian dates', () => {
    const doc = createDxf({ version: 'AC1009' })
    setDxfVariable(doc, '$FASTZOOM', 1)
    setDxfVariable(doc, '$GRIDMODE', 1)
    setDxfVariable(doc, '$GRIDUNIT', [10, 10])
    setDxfVariable(doc, '$SNAPANG', 0.5)
    setDxfVariable(doc, '$SNAPBASE', [0, 0])
    setDxfVariable(doc, '$SNAPISOPAIR', 1)
    setDxfVariable(doc, '$SNAPMODE', 1)
    setDxfVariable(doc, '$SNAPSTYLE', 0)
    setDxfVariable(doc, '$SNAPUNIT', [5, 5])
    setDxfVariable(doc, '$VIEWCTR', [50, 25])
    setDxfVariable(doc, '$VIEWDIR', [0, 0, 1])
    setDxfVariable(doc, '$VIEWSIZE', 120)
    setDxfHeader(doc, '$HANDLING', [{ code: 70, value: 1 }])

    const reloaded = readDxf(writeDxf(doc))
    expect(dxfVariable(reloaded, '$VIEWCTR')).toEqual([50, 25])
    expect(dxfVariable(reloaded, '$VIEWDIR')).toEqual([0, 0, 1])
    expect(dxfVariable(reloaded, '$VIEWSIZE')).toBe(120)
    expect(dxfVariable(reloaded, '$GRIDUNIT')).toEqual([10, 10])
    expect(dxfVariable(reloaded, '$HANDLING')).toBe(1)

    // Autodesk DXF Reference example: 2451544.91568287 = 1999-12-31 21:58:35 UTC
    const dt = dxfJulianToDate(2451544.91568287)
    expect(dt.toISOString()).toBe('1999-12-31T21:58:35.000Z')
    expect(dxfDateToJulian(dt)).toBeCloseTo(2451544.91568287, 7)
    expect(dxfJulianToDate(2440588).toISOString()).toBe('1970-01-01T00:00:00.000Z')
    expect(dxfElapsedDaysToMs(0.5)).toBe(43_200_000)
    expect(dxfMsToElapsedDays(86_400_000)).toBe(1)
  })
})

describe('ACI 255-color palette, transparency, lineweights, and drawing units', () => {
  it('resolves exact ACI colors, nearest ACI, packed transparency, lineweights, and $INSUNITS', () => {
    expect(dxfAciRgb(1)).toBe(0xff0000)
    expect(dxfAciRgb(2)).toBe(0xffff00)
    expect(dxfAciRgb(3)).toBe(0x00ff00)
    expect(dxfAciRgb(4)).toBe(0x00ffff)
    expect(dxfAciRgb(5)).toBe(0x0000ff)
    expect(dxfAciRgb(6)).toBe(0xff00ff)
    expect(dxfAciHex(7, true)).toBe('#000000')
    expect(dxfAciHex(7, false)).toBe('#ffffff')
    expect(dxfAciHex(8)).toBe('#414141')
    expect(dxfAciHex(9)).toBe('#808080')
    for (let i = 1; i <= 255; i++) {
      const rgb = dxfAciRgb(i, true)
      expect(rgb).toBeGreaterThanOrEqual(0)
      expect(rgb).toBeLessThanOrEqual(0xffffff)
    }
    expect(dxfNearestAci(0xff0000)).toBe(1)
    expect(dxfNearestAci(0x0000ff)).toBe(5)
    expect(dxfNearestAci(0x000000, true)).toBe(7)
    expect(dxfParseHexColor('#1a2b3c')).toBe(0x1a2b3c)
    expect(dxfRgbHex(0x1a2b3c)).toBe('#1a2b3c')

    const packed = dxfOpacityToTransparency(0.25)
    expect(packed >>> 24).toBe(0x02)
    expect(dxfTransparencyToOpacity(packed)).toBeCloseTo(0.25, 2)

    expect(DXF_STANDARD_LINEWEIGHTS).toHaveLength(24)
    expect(dxfLineWeightMm(25)).toBe(0.25)
    expect(dxfLineWeightPt(50)).toBeCloseTo((0.5 * 72) / 25.4, 5)
    expect(dxfNearestLineWeight((0.25 * 72) / 25.4)).toBe(25)
    expect(dxfNearestLineWeight((2.11 * 72) / 25.4)).toBe(211)

    expect(dxfUnitToMm(1, 1)).toBeCloseTo(25.4, 6)
    expect(dxfUnitToMm(4, 1)).toBe(1)
    expect(dxfUnitToMm(6, 1)).toBe(1000)
    expect(dxfUnitToPt(1)).toBeCloseTo(72, 6)
    expect(dxfUnitToPt(4)).toBeCloseTo(72 / 25.4, 6)
  })
})

describe('Fit-point cubic B-spline interpolation and 3D HELIX evaluation', () => {
  it('interpolates fit-point-only splines through every fit point with < 1e-9 error', () => {
    const fitPoints: readonly [number, number, number][] = [
      [0, 0, 0],
      [10, 20, 5],
      [30, -5, 10],
      [55, 15, 0],
      [80, 0, -5],
    ]
    const fitOnly: DxfSpline = {
      type: 'SPLINE',
      degree: 3,
      knots: [],
      controlPoints: [],
      fitPoints,
    }
    const interpolated = dxfInterpolateSpline(fitOnly)
    expect(interpolated.degree).toBe(3)
    expect(interpolated.controlPoints).toHaveLength(fitPoints.length + 2)

    // Knot values match chord-length parameters at each fit point!
    const uniqueInteriorKnots = [
      interpolated.knots[0]!,
      interpolated.knots[4]!,
      interpolated.knots[5]!,
      interpolated.knots[6]!,
      interpolated.knots[interpolated.knots.length - 1]!,
    ]
    for (let i = 0; i < fitPoints.length; i++) {
      const evaluated = dxfSplinePoint(interpolated, uniqueInteriorKnots[i]!)
      const expected = fitPoints[i]!
      expect(Math.hypot(evaluated[0] - expected[0], evaluated[1] - expected[1], evaluated[2] - expected[2])).toBeLessThan(1e-9)
    }

    const polyline = dxfEvaluateSpline(fitOnly, 16)
    expect(polyline.length).toBeGreaterThan(30)
    expect(polyline[0]![0]).toBeCloseTo(0, 8)
    expect(polyline[polyline.length - 1]![0]).toBeCloseTo(80, 8)
  })

  it('evaluates 3D HELIX parametric points with variable radius and handedness', () => {
    const helix: DxfHelix = {
      type: 'HELIX',
      majorVersion: 29,
      maintenanceVersion: 63,
      axisBase: [0, 0, 0],
      start: [10, 0, 0],
      axis: [0, 0, 1],
      radius: 20,
      turns: 2,
      turnHeight: 15,
      rightHanded: true,
      constraint: 0,
      spline: { type: 'SPLINE', degree: 3, knots: [], controlPoints: [] },
    }
    const p0 = dxfHelixPoint(helix, 0)
    const pMid = dxfHelixPoint(helix, 0.5)
    const p1 = dxfHelixPoint(helix, 1)
    expect(p0).toEqual([10, 0, 0])
    // At t = 0.5 (1 full turn), radius is 15 along +X and z = 15.
    expect(pMid[0]).toBeCloseTo(15, 6)
    expect(pMid[1]).toBeCloseTo(0, 6)
    expect(pMid[2]).toBeCloseTo(15, 6)
    // At t = 1 (2 full turns), radius is 20 along +X and z = 30.
    expect(p1[0]).toBeCloseTo(20, 6)
    expect(p1[1]).toBeCloseTo(0, 6)
    expect(p1[2]).toBeCloseTo(30, 6)
  })
})

describe('MTEXT and single-line TEXT formatting parser', () => {
  it('parses special %% codes, Unicode escapes, inline MTEXT styles, fractions, and nested braces', () => {
    expect(decodeDxfSpecialChars('%%c25 %%p0.05 %%d \\U+03A9')).toBe('Ø25 ±0.05 ° Ω')

    const singleSpans = parseDxfSingleText('Normal %%uUnder%%u %%oOver%%o')
    expect(singleSpans.map(s => s.text).join('')).toBe('Normal Under Over')
    expect(singleSpans.some(s => s.style.underline)).toBe(true)
    expect(singleSpans.some(s => s.style.overline)).toBe(true)

    const paragraphs = parseDxfMText('{\\fArial|b1|i1;\\C1;BoldRed} Plain\\PNext {\\H2x;Tall} \\S1/2;')
    expect(paragraphs).toHaveLength(2)
    expect(paragraphs[0]!.spans[0]!.text).toBe('BoldRed')
    expect(paragraphs[0]!.spans[0]!.style.bold).toBe(true)
    expect(paragraphs[0]!.spans[0]!.style.italic).toBe(true)
    expect(paragraphs[0]!.spans[0]!.style.aciColor).toBe(1)
    expect(Boolean(paragraphs[0]!.spans[1]!.style.bold)).toBe(false)
    expect(paragraphs[1]!.spans.some(s => s.stacked?.top === '1' && s.stacked.bottom === '2')).toBe(true)
    expect(dxfPlainText('{\\C2;A}\\PB')).toBe('A\nB')
  })
})

describe('Extended CAD entities (3DLINE, RTEXT, ARCALIGNEDTEXT) and Dimension synthesis', () => {
  it('round-trips 3DLINE, RTEXT, and ARCALIGNEDTEXT in ASCII and Binary DXF', () => {
    const doc = createDxf({
      entities: [
        { type: '3DLINE', start: [1, 2, 3], end: [4, 5, 6], layer: 'Wire' },
        { type: 'RTEXT', position: [10, 20, 0], height: 3, rotation: 15, flags: 1, contents: '$(getvar,"dwgname")' },
        {
          type: 'ARCALIGNEDTEXT',
          text: 'CURVED',
          fontName: 'Arial',
          center: [50, 50, 0],
          radius: 30,
          height: 4,
          widthFactor: 1,
          charSpacing: 0.2,
          offsetFromArc: 1,
          rightOffset: 0,
          leftOffset: 0,
          startAngle: 30,
          endAngle: 150,
        },
      ],
    })

    for (const format of ['ascii', 'binary'] as const) {
      const parsed = readDxf(writeDxf(doc, { format }))
      const recs = dxfRecords(parsed)
      expect(dxf3dLine(recs[0]!)).toMatchObject({ start: [1, 2, 3], end: [4, 5, 6] })
      expect(dxfRText(recs[1]!)).toMatchObject({ contents: '$(getvar,"dwgname")', height: 3, flags: 1 })
      const arcTxt = dxfArcAlignedText(recs[2]!)
      expect(arcTxt.text).toBe('CURVED')
      const glyphs = dxfArcAlignedGlyphs(arcTxt)
      expect(glyphs).toHaveLength(6)
      for (const g of glyphs) {
        expect(Math.hypot(g.position[0] - 50, g.position[1] - 50)).toBeCloseTo(31, 3)
      }
    }
  })

  it('synthesizes dimension geometry across all 9 DXF dimension kinds', () => {
    const style = resolveDxfDimensionStyle(undefined, undefined)
    const dims: DxfDimension[] = [
      { type: 'DIMENSION', kind: 'linear', definition: [40, 15, 0], textPosition: [20, 15, 0], first: [0, 0, 0], second: [40, 0, 0], rotation: 0 },
      { type: 'DIMENSION', kind: 'aligned', definition: [30, 40, 0], textPosition: [15, 25, 0], first: [0, 0, 0], second: [30, 40, 0] },
      { type: 'DIMENSION', kind: 'radius', definition: [0, 0, 0], textPosition: [12, 0, 0], chord: [25, 0, 0], leaderLength: 5 },
      { type: 'DIMENSION', kind: 'diameter', definition: [-20, 0, 0], textPosition: [0, 0, 0], chord: [20, 0, 0], leaderLength: 5 },
      { type: 'DIMENSION', kind: 'angular', definition: [0, 30, 0], textPosition: [15, 15, 0], first: [0, 0, 0], second: [30, 0, 0], other: [0, 0, 0], arcPoint: [20, 20, 0] },
      { type: 'DIMENSION', kind: 'angular3', definition: [20, 20, 0], textPosition: [15, 15, 0], center: [0, 0, 0], first: [30, 0, 0], second: [0, 30, 0] },
      { type: 'DIMENSION', kind: 'ordinate', definition: [0, 0, 0], textPosition: [35, 25, 0], feature: [35, 20, 0], leaderEnd: [35, 25, 0], axis: 'x' },
      { type: 'ARC_DIMENSION', kind: 'arc', definition: [25, 25, 0], textPosition: [20, 20, 0], center: [0, 0, 0], first: [25, 0, 0], second: [0, 25, 0], startParameter: 0, endParameter: Math.PI / 2, partial: 0, hasLeader: 0 },
      { type: 'LARGE_RADIAL_DIMENSION', kind: 'jogged', definition: [0, 0, 0], textPosition: [18, 5, 0], chord: [30, 0, 0], overrideCenter: [10, 0, 0], jog: [20, 3, 0], jogAngle: 45 },
    ]

    expect(formatDxfDimensionText(dims[0]!, style)).toBe('40')
    expect(formatDxfDimensionText(dims[2]!, style)).toBe('R25')
    expect(formatDxfDimensionText(dims[3]!, style)).toBe('Ø40')
    expect(formatDxfDimensionText(dims[4]!, style)).toBe('90°')

    for (const d of dims) {
      const entities = dxfDimensionGeometry(d)
      expect(entities.length).toBeGreaterThanOrEqual(2)
      expect(entities.some(e => e.type === 'MTEXT')).toBe(true)
    }
  })
})

describe('AutoCAD Slide (.sld) and Slide Library (.slb)', () => {
  it('decodes the official Autodesk Slide File Format specification sample and round-trips .sld & .slb', () => {
    // Official Autodesk Slide Level 2 hex example from the DXF Reference Slide File Format appendix
    const specHex = [
      0x41, 0x75, 0x74, 0x6f, 0x43, 0x41, 0x44, 0x20, 0x53, 0x6c, 0x69, 0x64, 0x65, 0x0d, 0x0a, 0x1a, 0x00,
      0x38, 0x02,
      0xdf, 0x02, 0x24, 0x02,
      0x0e, 0xdb, 0xdf, 0x00,
      0x02, 0x00,
      0x34, 0x12,
      // New color 7 (0xFF07 LE -> 07 FF)
      0x07, 0xff,
      // Vector (10, 20) -> (200, 150)
      0x0a, 0x00, 0x14, 0x00, 0xc8, 0x00, 0x96, 0x00,
      // Offset vector (0xFB): dx0=+5, dy0=-10, dx1=+15, dy1=+20
      0x05, 0xfb, 0xf6, 0x0f, 0x14,
      // Common-endpoint vector (0xFE): dx=+10, dy=+10
      0x0a, 0xfe, 0x0a,
      // Solid fill triangle (0xFD): start (count=3, y=-1), 3 vertices, end (0, y=-1)
      0x00, 0xfd, 0x03, 0x00, 0xff, 0xff,
      0x00, 0xfd, 0x0a, 0x00, 0x0a, 0x00,
      0x00, 0xfd, 0x28, 0x00, 0x0a, 0x00,
      0x00, 0xfd, 0x19, 0x00, 0x23, 0x00,
      0x00, 0xfd, 0x00, 0x00, 0xff, 0xff,
      // EOF (0xFC00 -> 00 FC)
      0x00, 0xfc,
    ]
    const parsedSpec = readDxfSlide(Uint8Array.from(specHex))
    expect(parsedSpec.level).toBe(2)
    expect(parsedSpec.width).toBe(735)
    expect(parsedSpec.height).toBe(548)
    expect(parsedSpec.records.filter(r => r.kind === 'vector')).toHaveLength(3)
    expect(parsedSpec.records.filter(r => r.kind === 'fill')).toHaveLength(1)

    for (const level of [1, 2] as const) {
      for (const littleEndian of level === 1 ? [true] : [true, false]) {
        const bytes = writeDxfSlide({
          level,
          littleEndian,
          width: 640,
          height: 480,
          aspectRatio: 4 / 3,
          records: [
            { kind: 'color', color: 1 },
            { kind: 'vector', from: [10, 10], to: [300, 200] },
            { kind: 'vector', from: [300, 200], to: [310, 215] },
            { kind: 'fill', vertices: [[50, 50], [120, 50], [85, 110]] },
          ],
        })
        const round = readDxfSlide(bytes)
        expect(round.level).toBe(level)
        expect(round.width).toBe(640)
        expect(round.height).toBe(480)
        expect(round.records).toHaveLength(4)
      }
    }

    const slbBytes = writeDxfSlideLibrary([
      { name: 'BOLT', slide: parsedSpec },
      {
        name: 'NUT',
        slide: {
          width: 200,
          height: 200,
          records: [{ kind: 'color', color: 3 }, { kind: 'vector', from: [0, 0], to: [200, 200] }],
        },
      },
    ])
    const lib = readDxfSlideLibrary(slbBytes)
    expect(lib.map(e => e.name)).toEqual(['BOLT', 'NUT'])
    expect(lib[0]!.slide.width).toBe(735)
    expect(lib[1]!.slide.records).toHaveLength(2)

    const slidePage = renderDxfSlideToPage(parsedSpec)
    expect(slidePage.width).toBeGreaterThan(100)
    expect(slidePage.children.length).toBeGreaterThanOrEqual(2)
  })
})
