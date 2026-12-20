import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfRecords, dxfPrimitive, dxfPrimitiveIssues, dxfPrimitiveFields, dxfPrimitiveBounds, dxfPrimitivePoint, dxfNormalizeEllipse, dxfFaceEdges,
  setDxfPrimitives, dxfProxyGraphics, setDxfProxyGraphics, dxfValue, type DxfPrimitive, type DxfRecord, type DxfTransform
} from '../../src/index.js'

const arc = { type: 'ARC', center: [1, 2, 3], radius: 2, startAngle: 300, endAngle: 60, extrusion: [0, 0, -1], thickness: -4 } as const
const ellipse = { type: 'ELLIPSE', center: [1, 2, 3], majorAxis: [0, 4, 0], ratio: 0.5, extrusion: [2, 0, 0] } as const
const tri = [[0, 0], [1, 0], [1, 1]] as const
const shapes: DxfPrimitive[] = [
  { type: 'POINT', point: [2, 2, 5], thickness: 1, ucsAngle: -30, extrusion: [0, 0, 1] },
  { type: 'LINE', start: [1, 1, 1], end: [4, 5, 6], extrusion: [0, 1, 0], thickness: -2 },
  { type: 'RAY', origin: [1, 1, 1], direction: [0, 0, 1] },
  { type: 'XLINE', origin: [4, 4, 4], direction: [0, 1, 0] },
  { type: 'CIRCLE', center: [1, 2, 3], radius: 2, thickness: 3 }, arc,
  { ...ellipse, startParameter: 0, endParameter: Math.PI },
  { type: '3DFACE', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 0]], invisibleEdges: 10 },
  { type: 'SOLID', corners: [[0, 0, 0], [1, 0, 0], [0, 4, 0], [1, 4, 0]], thickness: -1 },
  { type: 'TRACE', corners: [[0, 0, 1], [1, 0, 1], [0, 4, 1], [1, 4, 1]], extrusion: [0, 1, 0] }
]
function close(p: readonly number[], expected: readonly number[]) {
  for (let i = 0; i < 3; i++)expect(p[i]).toBeCloseTo(expected[i]!, 10)
}
describe('DXF basic primitives', () => {
  for (const version of ['AC1006', 'AC1009', 'AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
    it('writes all applicable fields in ' + version, () => {
      const entities = shapes.filter(e => version >= 'AC1012' || !['ELLIPSE', 'RAY', 'XLINE'].includes(e.type))
      const doc = createDxf({ version, entities })
      for (const format of ['ascii', 'binary'] as const) {
        const records = dxfRecords(readDxf(writeDxf(doc, { format })))
        expect(records.map(dxfPrimitive)).toEqual(entities)
        for (const r of records) {
          const fields = dxfPrimitiveFields(dxfPrimitive(r), version)
          expect(r.groups.slice(-fields.length)).toEqual(fields)
        }
      }
    })
  }
  it('reads unordered legacy coordinates, skips application data and preserves unchanged records', () => {
    const doc = readDxf('0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nA\n10\n1\n11\n2\n102\n{D\n10\n33\n102\n}\n999\nline\n20\n3\n21\n4\n62\n1\n1001\nTEST\n1010\n45\n0\nENDSEC\n0\nEOF\n')
    const r = dxfRecords(doc)[0]!, p = dxfPrimitive(r), before = writeDxf(doc)
    expect(p).toEqual({ type: 'LINE', start: [1, 3], end: [2, 4] })
    setDxfPrimitives(doc, [{ record: r, primitive: p }])
    expect(writeDxf(doc)).toEqual(before)
    setDxfPrimitives(doc, [{ record: r, primitive: { type: 'LINE', start: [0, 0], end: [5, 6] } }])
    const updated = dxfRecords(doc)[0]!
    expect(dxfValue(updated, 10, 1)).toBe(33)
    expect(dxfValue(updated, 1010)).toBe(45)
    expect(dxfValue(updated, 999)).toBe('line')
    expect(dxfValue(updated, 62)).toBe(1)
    expect(dxfPrimitive(updated)).toMatchObject({ end: [5, 6, 0] })
  })
  it('commits edits atomically and removes only stale display data', () => {
    const doc = createDxf({ entities: [arc, ellipse] })
    setDxfProxyGraphics(doc, dxfRecords(doc)[0]!, { sizeCode: 160, commands: [{ type: 7, data: new Uint8Array(4) }] })
    const [r, s] = dxfRecords(doc) as [DxfRecord, DxfRecord]
    const edit = { record: r, primitive: { ...arc, radius: 7 } }
    const before = writeDxf(doc)
    expect(() => setDxfPrimitives(doc, [edit, { record: s, primitive: { ...ellipse, ratio: 0 } }])).toThrow()
    expect(() => setDxfPrimitives(doc, [edit, edit])).toThrow()
    expect(() => setDxfPrimitives(doc, [{ record: r, primitive: ellipse }])).toThrow()
    setDxfPrimitives(doc, [{ record: r, primitive: dxfPrimitive(r) }])
    expect(writeDxf(doc)).toEqual(before)
    expect(dxfProxyGraphics(dxfRecords(doc)[0]!)).toBeDefined()
    setDxfPrimitives(doc, [{ record: s, primitive: { ...ellipse, ratio: 0.3 } }, edit])
    const a = dxfRecords(doc)[0]!
    expect(dxfProxyGraphics(a)).toBeUndefined()
    expect(dxfValue(a, 5)).toBe(dxfValue(r, 5))
    expect(dxfPrimitive(a)).toMatchObject({ radius: 7 })
    expect(() => setDxfPrimitives(doc, [edit])).toThrow(/stale/)
  })
  it('checks corrupt fields and invalid new geometry separately', () => {
    const r = dxfRecords(createDxf({ entities: [arc] }))[0]!
    expect(() => dxfPrimitive({ ...r, groups: r.groups.filter(g => g.code !== 51) })).toThrow(/51/)
    expect(() => dxfPrimitive({ ...r, groups: [...r.groups, { code: 10, value: 0 }] })).toThrow(/Duplicate/)
    expect(() => dxfPrimitive({ ...r, groups: [...r.groups, { code: 102, value: '{X' }] })).toThrow(/Unclosed/)
    expect(dxfPrimitiveIssues({ type: 'LINE', start: [1, 2, 0], end: [1, 2] })).toEqual(['coincident-endpoints'])
    const bad: DxfPrimitive[] = [{ ...arc, radius: 0 }, { ...arc, radius: -1 }, { ...ellipse, ratio: 2 }, { ...ellipse, majorAxis: [1, 0, 0] },
    { ...ellipse, majorAxis: [0, 0] }, { ...arc, extrusion: [0, 0] }, { type: '3DFACE', corners: tri, invisibleEdges: 16 }, { type: 'XLINE', origin: [1, 1], direction: [0, 0] }]
    for (const e of bad) {
      expect(dxfPrimitiveIssues(e).length).toBeGreaterThan(0)
      expect(() => createDxf({ entities: [e] })).toThrow()
    }
    expect(() => createDxf({ version: 'AC1009', entities: [ellipse] })).toThrow()
    expect(() => dxfPrimitiveFields({ ...arc, endAngle: NaN })).toThrow()
  })
  it('handles clockwise-looking arcs with a reversed normal, wrapped angles and negative thickness', () => {
    close(dxfPrimitivePoint(arc, 0), [-2, 2 - Math.sqrt(3), -3])
    close(dxfPrimitivePoint(arc, 0.5), [-3, 2, -3])
    const { min, max } = dxfPrimitiveBounds(arc)
    close(min, [-3, 2 - Math.sqrt(3), -3])
    close(max, [-2, 2 + Math.sqrt(3), 1])
    expect(dxfPrimitiveBounds(shapes[1]!)).toEqual({ min: [1, -1, 1], max: [4, 5, 6] })
  })
  it('finds derivative extrema in all three axes after shearing and translating', () => {
    const m: DxfTransform = [0, 1, 2, 8, 0, -2, 1, -4, 1, 0, 0, 2]
    const { min, max } = dxfPrimitiveBounds(ellipse, m)
    close(min, [16 - Math.sqrt(32), -5 - Math.sqrt(68), 3])
    close(max, [16 + Math.sqrt(32), -5 + Math.sqrt(68), 3])
    close(dxfPrimitivePoint(ellipse, 0.25, m), [20, -3, 3])
  })
  it('changes the major axis without changing ellipse endpoints or travel direction', () => {
    for (const [s, t] of [[0, 2 * Math.PI], [5, 2], [2, 4], [1, 1], [0.3, 0.3 + 2 * Math.PI]] as const) {
      const e = { ...ellipse, ratio: 2, startParameter: s, endParameter: t }
      const normalized = dxfNormalizeEllipse(e)
      expect(normalized.ratio).toBe(0.5)
      expect(normalized.majorAxis).toEqual([0, 0, 8])
      for (let j = 0; j <= 60; j++)close(dxfPrimitivePoint(normalized, j / 60), dxfPrimitivePoint(e, j / 60))
    }
  })
  it('retains triangle edge numbering and the alternate solid perimeter', () => {
    for (let mask = 0; mask < 16; mask++) {
      const edges = dxfFaceEdges({ type: '3DFACE', corners: tri, invisibleEdges: mask })
      expect(edges.map(e => e.visible)).toEqual([1, 2, 4, 8].map(b => !(mask & b)))
      expect(edges[2]!.start).toEqual(edges[2]!.end)
      expect(edges[3]!.end).toEqual([0, 0, 0])
    }
    const edges = dxfFaceEdges({ type: 'SOLID', corners: [[0, 0], [2, 0], [0, 1], [2, 1]], extrusion: [0, 1, 0] })
    expect(edges.map(e => e.start)).toEqual([[0, 0, 0], [-2, 0, 0], [-2, 0, 1], [0, 0, 1]])
  })
  it('uses distance on rays and signed distance on construction lines', () => {
    const ray = { type: 'RAY', origin: [1, 2, 3], direction: [-3, 4, 0] } as const
    expect(dxfPrimitiveIssues(ray)).toEqual(['non-unit-direction'])
    expect(dxfPrimitivePoint(ray, 5)).toEqual([-2, 6, 3])
    expect(() => dxfPrimitivePoint(ray, -1)).toThrow()
    expect(dxfPrimitiveBounds(ray)).toEqual({ min: [-Infinity, 2, 3], max: [1, Infinity, 3] })
    const line = { ...ray, type: 'XLINE' } as const
    expect(dxfPrimitivePoint(line, -5)).toEqual([4, -2, 3])
    expect(dxfPrimitiveBounds(line)).toEqual({ min: [-Infinity, -Infinity, 3], max: [Infinity, Infinity, 3] })
  })
})
