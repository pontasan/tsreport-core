import { describe, expect, it } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfDimension, dxfDimensionFields, dxfDimensionMeasurement,
  dxfDimensionScale, dxfDimensionSetting, dxfDimensionStyle, dxfDimensionStyleFields,
  dxfDimensionOverrides, dxfDimensionOverrideGroups, dxfHandles, dxfLeader, dxfMultiLeader,
  dxfRecords, dxfValue, dxfTolerance, dxfOcsTransform, dxfWorldToOcs, dxfTransformPoint,
  dxfInsertTransform, dxfInsert, dxfPlacements, dxfBlocks, type DxfDimension, type DxfPoint,
  type DxfMultiLeader, type DxfDimensionOverride,
} from '../../src/index.js'

const origin = [0, 0, 0] as const
const base = { type: 'DIMENSION', definition: origin, textPosition: origin } as const
const linear: DxfDimension = { ...base, kind: 'linear', first: [0, 0, 0], second: [3, 4, 5], rotation: 90 }
const samples: [DxfDimension, number][] = [
  [linear, 4],
  [{ ...base, kind: 'aligned', first: [0, 0, 5], second: [3, 4, 0] }, 5],
  [{ ...base, kind: 'diameter', chord: [0, 6, 0] }, 6],
  [{ ...base, kind: 'radius', chord: [-3, 4, 0] }, 5],
  [{ ...base, kind: 'angular', definition: [1, 1, 0], first: origin, second: [1, 0, 0], other: origin, arcPoint: [-1, 1, 0] }, 3 * Math.PI / 4],
  [{ ...base, kind: 'angular3', definition: [0, -1, 0], first: [1, 0, 0], second: [0, 1, 0], center: origin }, 3 * Math.PI / 2],
  [{ ...base, kind: 'ordinate', feature: [-5, 7, 0], leaderEnd: origin, axis: 'x' }, -5],
  [{ ...base, kind: 'ordinate', feature: [-5, 7, 0], leaderEnd: origin, axis: 'y', horizontalDirection: -90 }, 5],
  [{ ...base, type: 'LARGE_RADIAL_DIMENSION', kind: 'jogged', overrideCenter: [2, 0, 0], jog: [4, 0, 0], chord: [10, 0, 0], jogAngle: 0.5 }, 10],
  [{
    ...base, type: 'ARC_DIMENSION', kind: 'arc', center: origin, first: [4, 0, 0], second: [0, 4, 0],
    startParameter: 0, endParameter: Math.PI / 2, partial: 0, hasLeader: 0
  }, 2 * Math.PI],
]

describe('Dimensions and style references', () => {
  it.each(samples)('derives the measurement from the definition points %#', (data, expected) => {
    const entity = { ...data, storedMeasurement: 999, text: ' ' }
    const doc = createDxf({ entities: [entity] })
    for (const format of ['ascii', 'binary'] as const) {
      const r = dxfRecords(readDxf(writeDxf(doc, { format })))[0]!
      const d = dxfDimension(r)
      expect(d.kind).toBe(data.kind)
      expect(d.text).toBe(' ')
      expect(d.storedMeasurement).toBe(999)
      expect(dxfDimensionMeasurement(d)).toBeCloseTo(expected, 10)
      expect(dxfDimensionFields(d)).toEqual(r.groups.slice(r.groups.findIndex(g => g.value === 'AcDbDimension')))
    }
  })

  it('keeps the two 70 fields of arc dimensions and dimension style changes distinct', () => {
    const arc = samples.at(-1)![0]
    if (arc.kind !== 'arc') throw new Error('Missing arc fixture')
    const d = { ...arc, partial: 1, flags: 160, startParameter: Math.PI * 1.5, endParameter: 0 }
    const r = dxfRecords(createDxf({ entities: [d] }))[0]!
    expect(dxfValue(r, 70)).toBe(165)
    expect(dxfValue(r, 70, 1)).toBe(1)
    expect(dxfDimensionMeasurement(dxfDimension(r))).toBeCloseTo(2 * Math.PI)
  })

  it('writes style handles as 105, links the text style and resolves paper-only and per-record factors', () => {
    const override: DxfDimensionOverride[] = [{ variable: 144, field: { code: 1040, value: 25.4 } }]
    const style = { name: 'Paper', settings: [dxfDimensionSetting('DIMLFAC', -2)] }
    const d = { ...linear, style: style.name }
    const doc = createDxf({ dimensionStyles: [style], entities: [d, { ...d, extra: dxfDimensionOverrideGroups(override) }], paperSpace: [d] })
    const [m, custom, p] = dxfRecords(doc)
    expect(dxfDimensionScale(doc, m!)).toBe(1)
    expect(dxfDimensionScale(doc, p!)).toBe(2)
    expect(dxfDimensionScale(doc, custom!)).toBe(25.4)
    expect(dxfDimensionOverrides(custom!)).toEqual(override)
    const row = dxfRecords(doc, 'TABLES').find(r => r.type === 'DIMSTYLE')!
    expect(dxfHandles(doc).get(String(dxfValue(row, 105)))!.type).toBe('DIMSTYLE')
    expect(dxfHandles(doc).get(String(dxfValue(row, 340)))!.type).toBe('STYLE')
    expect(dxfDimensionStyleFields(dxfDimensionStyle(row))).toEqual(row.groups.slice(-4))
    expect(dxfDimensionSetting('DIMBLK', 'Arrow', 'AC1009')).toEqual({ code: 5, value: 'Arrow' })
    expect(dxfDimensionSetting('DIMBLK', 'F')).toEqual({ code: 342, value: 'F' })
    expect(() => dxfDimensionSetting('DIMLFAC', '2')).toThrow()
  })

  it('supports anonymous dimension pictures and legacy 2D coordinates', () => {
    const doc = createDxf({
      version: 'AC1009', blocks: [{ name: '*D1', entities: [{ type: 'LINE', start: [0, 0], end: [3, 0] }] }],
      entities: [{ ...linear, block: '*D1', definition: [3, 1], textPosition: [1.5, 1], flags: null }]
    })
    const blk = dxfBlocks(doc)[0]!
    expect(dxfValue(blk.header, 70)).toBe(1)
    const r = dxfRecords(readDxf(writeDxf(doc, { format: 'binary' })))[0]!
    expect(dxfDimension(r).definition).toEqual([3, 1])
    expect(dxfValue(r, 100)).toBeUndefined()
    expect(dxfValue(r, 70)).toBeUndefined()
  })

  it('rejects malformed subtype points, invalid flags and undefined angles', () => {
    const r = dxfRecords(createDxf({ entities: [linear] }))[0]!
    expect(() => dxfDimension({ ...r, groups: r.groups.filter(g => g.code !== 24) })).toThrow(/24/)
    expect(() => dxfDimensionFields({ ...linear, flags: 1 })).toThrow()
    expect(() => dxfDimensionMeasurement({ ...base, kind: 'angular', first: origin, second: [1, 1], other: origin, arcPoint: [1, 1] })).toThrow(/Degenerate/)
  })
})

describe('Annotation content', () => {
  it('preserves leader references, hook flags and tolerance strings', () => {
    const d = createDxf({
      entities: [
        {
          type: 'LEADER', style: 'Standard', vertices: [[1, 0, 0], [3, 3, 0]], arrow: false, annotationType: 1,
          hook: true, hookDirection: 0, annotation: 'A', textWidth: 8, horizontal: [1, 0, 0], annotationOffset: [0, 1, 0]
        },
        { type: 'TOLERANCE', style: 'Standard', text: '{\\Fgdt;j}%%v2', position: [3, 3, 0], xAxis: [1, 0, 0] },
      ]
    })
    const [a, b] = dxfRecords(readDxf(writeDxf(d)))
    expect(dxfLeader(a!)).toMatchObject({ arrow: false, hook: true, annotation: 'A', vertices: [[1, 0, 0], [3, 3, 0]] })
    expect(dxfTolerance(b!).text).toBe('{\\Fgdt;j}%%v2')
  })

  it('distinguishes repeated content and structural markers in multileaders', () => {
    const node = {
      hasLastPoint: true, hasDogleg: true, lastPoint: [1, 2, 3], dogleg: [1, 0, 0], index: 0, doglegLength: 1,
      breaks: [{ start: [1, 1, 0], end: [2, 1, 0] }],
      lines: [{ vertices: [[0, 1, 0], [3, 1, 0]], index: 0, color: -1, breaks: [{ index: 0, segments: [{ start: [1, 1, 0], end: [2, 1, 0] }] }] }]
    } as const
    const ml: DxfMultiLeader = {
      type: 'MULTILEADER', version: 2, properties: {
        style: 'B', overrides: 8,
        arrows: [{ index: 0, handle: 'A' }], attributes: [{ handle: 'C', index: 2, width: 4, text: 'LEADER{' }]
      },
      context: { text: { text: 'LEADER_LINE{', columnHeights: [2, 3] }, leaders: [node, { ...node, index: 1 }] }
    }
    const r = dxfRecords(readDxf(writeDxf(createDxf({ entities: [ml] }), { format: 'binary' })))[0]!
    expect(dxfMultiLeader(r)).toEqual(ml)
    r.groups.find(g => g.code === 305)!.value = '?'
    expect(() => dxfMultiLeader(r)).toThrow(/marker/)
    const broken = { ...ml, context: { leaders: [], block: { matrix: [1] } } }
    expect(() => createDxf({ entities: [broken] })).toThrow(/matrix/)
  })
})

describe('Object coordinates and block transforms', () => {
  it('chooses the documented axes at the polar boundary and handles mirrored normals', () => {
    const x = 1 / 64
    const m = dxfOcsTransform([x, 0, Math.sqrt(1 - x * x)])
    expect(dxfTransformPoint(m, [1, 0, 0])).toEqual([0, 1, 0])
    expect(dxfTransformPoint(dxfOcsTransform([0, 0, -2]), [2, 3, 4])).toEqual([-2, 3, -4])
    for (const n of [[0, 1, 0], [1, 2, 3], [x / 2, 0, 1]] as DxfPoint[]) {
      const p = dxfWorldToOcs(dxfTransformPoint(dxfOcsTransform(n), [2, 3, 4]), n)
      p.forEach((v, i) => expect(v).toBeCloseTo(i + 2, 12))
    }
    expect(() => dxfOcsTransform([0, 0, 0])).toThrow()
  })

  it('applies base points, nonuniform scales, array spacing, nested rotations and inherited layers', () => {
    const doc = createDxf({
      blocks: [
        { name: 'P', base: [1, 1], entities: [{ type: 'POINT', point: [3, 2, 0] }] },
        { name: 'Q', entities: [{ type: 'INSERT', name: 'P', position: [5, 6], scale: [-2, 3], rotation: 90 }] },
      ], paperSpace: [{
        type: 'INSERT', name: 'Q', position: [10, 20], layer: 'Outline', columns: 2, columnSpacing: 8, rotation: 90, scale: [2, 3],
        attributes: [{ tag: 'N', position: [10, 21], height: 1, text: 'A' }]
      }]
    })
    const placements = Array.from(dxfPlacements(doc))
    const points = placements.filter(p => !p.attached)
    expect(points).toHaveLength(2)
    expect(points.every(p => p.layer === 'Outline' && p.paperSpace && p.path.length === 2)).toBe(true)
    for (const [i, p] of points.entries()) {
      const [x, y] = dxfTransformPoint(p.transform, [3, 2, 0])
      expect(x).toBeCloseTo(4)
      expect(y).toBeCloseTo(24 + 8 * i)
    }
    const attrs = placements.filter(p => p.attached)
    expect(dxfTransformPoint(attrs[1]!.transform, [10, 21, 0])[1]).toBeCloseTo(29)
    expect(() => dxfInsertTransform(dxfInsert(dxfRecords(doc)[0]!), origin, 0, 2)).toThrow()
  })
})
