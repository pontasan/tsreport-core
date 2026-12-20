import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, appendDxfEntity, dxfRecords, dxfClasses, dxfValue,
  dxfSequences, dxfPolyline, dxfBulgePoint, dxfLightweightPolyline, dxfSpline,
  dxfSplineFields, dxfSplinePoint, dxfHelix, dxfShape, dxfMline, dxfMlineStyle,
  dxfDictionary, dxfHandles, type DxfMline, type DxfPolyline, type DxfSpline,
  type DxfHelix, type DxfMlineStyle,
} from '../../src/index.js'

const arc: DxfSpline = {
  type: 'SPLINE', degree: 2, knots: [2, 2, 2, 5, 5, 5], weights: [1, Math.SQRT1_2, 1],
  controlPoints: [[1, 0, 2], [1, 1, 2], [0, 1, 2]], planar: true, extrusion: [0, 0, 1], knotTolerance: 1e-9
}
const mesh: DxfPolyline = {
  type: 'POLYLINE', kind: 'polyface', vertices: [[0, 0], [2, 0], [2, 1], [0, 1]],
  faces: [[-1, 2, 3, 0], [3, -4, 1], [1], [2, 3]]
}
const style: DxfMlineStyle = { name: 'Walls', elements: [{ offset: 2, color: 1 }, { offset: -2 }], flags: 17, description: 'Two lines' }
const wall: DxfMline = {
  type: 'MLINE', style: 'walls', styleHandle: 'ABCD', scale: 2, justification: 1, start: [0, 0],
  suppressStart: true, vertices: [0, 10].map(x => ({
    position: [x, 0], direction: [1, 0], miter: [0, 1],
    elements: [{ parameters: [1, 2, 3], fill: [2, 3] }, { parameters: [] }]
  }))
}
const helix: DxfHelix = {
  type: 'HELIX', spline: arc, majorVersion: 33, maintenanceVersion: 29,
  axisBase: [2, 3], axis: [0, 0, 1], start: [1, 0], radius: 1, turns: 3, turnHeight: 2, rightHanded: false, constraint: 1
}

describe('DXF curves and compound records', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('preserves signed polyface indices, topology and owner links in ' + format, () => {
      const d = readDxf(writeDxf(createDxf({ entities: [mesh] }), { format }))
      const seq = dxfSequences(dxfRecords(d))[0]!
      const p = dxfPolyline(seq)
      expect(p.faces).toEqual(mesh.faces)
      expect(p.vertices).toHaveLength(4)
      for (const v of [...seq.children, seq.end!]) expect(dxfValue(v, 330)).toBe(dxfValue(seq.header, 5))
      expect(seq.children[4]!.groups.filter(g => g.code === 100).map(g => g.value)).toEqual(['AcDbEntity', 'AcDbFaceRecord'])
      seq.children[4]!.groups.find(g => g.code === 72)!.value = 9
      expect(() => dxfPolyline(seq)).toThrow()
    })
    it('keeps spline and helix subclasses separate in ' + format, () => {
      const d = readDxf(writeDxf(createDxf({ entities: [arc, helix] }), { format }))
      const [r, h] = dxfRecords(d)
      expect(dxfClasses(d).find(c => c.name === 'HELIX')?.instances).toBe(1)
      expect(dxfSpline(r!).weights).toEqual(arc.weights)
      const shape = dxfHelix(h!)
      expect(shape.spline).toEqual(dxfSpline(r!))
      expect(shape.axisBase).toEqual([2, 3, 0])
      expect(shape.rightHanded).toBe(false)
      expect(shape.turnHeight).toBe(2)
    })
    it('binds styles through the named dictionary for blocks, spaces and append in ' + format, () => {
      const d = createDxf({ mlineStyles: [style], blocks: [{ name: 'B', entities: [wall] }], paperSpace: [wall], entities: [wall] })
      appendDxfEntity(d, wall)
      const copy = readDxf(writeDxf(d, { format }))
      const byId = dxfHandles(copy)
      const root = dxfDictionary(dxfRecords(copy, 'OBJECTS')[0]!)
      const dict = byId.get(root.get('ACAD_MLINESTYLE')!)!
      const handle = dxfDictionary(dict).get('Walls')!
      expect(dxfMlineStyle(byId.get(handle)!).elements[1]!.offset).toBe(-2)
      const records = [...dxfRecords(copy), ...dxfRecords(copy, 'BLOCKS')].filter(r => r.type === 'MLINE')
      expect(records).toHaveLength(4)
      for (const r of records) {
        const m = dxfMline(r)
        expect(m.styleHandle).toBe(handle)
        expect(m.style).toBe('Walls')
        expect(m.vertices[0]!.elements[0]!.fill).toEqual([2, 3])
        expect(m.suppressStart).toBe(true)
      }
      records[0]!.groups.find(g => g.code === 74)!.value = 999
      expect(() => dxfMline(records[0]!)).toThrow()
    })
  }
  it('evaluates a rational quarter circle on its native interval', () => {
    expect(dxfSplinePoint(arc, 2)).toEqual([1, 0, 2])
    expect(dxfSplinePoint(arc, 5)).toEqual([0, 1, 2])
    const [x, y, z] = dxfSplinePoint(arc, 3.5)
    expect(x).toBeCloseTo(Math.SQRT1_2, 14)
    expect(y).toBeCloseTo(x, 14)
    expect(z).toBeCloseTo(2, 14)
    expect(() => dxfSplinePoint(arc, 1.9)).toThrow()
  })
  it('handles repeated knots, fit data and rejects malformed frames', () => {
    const s: DxfSpline = {
      type: 'SPLINE', degree: 2, knots: [0, 0, 0, 1, 1, 2, 2, 2],
      controlPoints: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]]
    }
    expect(dxfSplinePoint(s, 1)).toEqual([1, 1, 0])
    const fit: DxfSpline = { type: 'SPLINE', degree: 3, knots: [], controlPoints: [], fitPoints: [[1, 0], [1, 1], [2, 1]], startTangent: [1, 0] }
    const r = dxfRecords(createDxf({ entities: [fit] }))[0]!
    expect(dxfSpline(r).fitPoints).toHaveLength(3)
    expect(() => dxfSplinePoint(fit, 0)).toThrow()
    r.groups.find(g => g.code === 74)!.value = 0
    expect(() => dxfSpline(r)).toThrow()
    expect(() => dxfSplineFields({ ...arc, weights: [1] })).toThrow()
    expect(() => dxfSplineFields({ ...arc, knots: [0, 0, 1, 0, 1, 1] })).toThrow()
    expect(() => createDxf({ version: 'AC1018', entities: [helix] })).toThrow()
  })
  it('distinguishes straight, major, minor and clockwise arcs', () => {
    for (const b of [0, 1, -1, 2, -3, 1e-12]) {
      const [x, y] = dxfBulgePoint([0, 0], [2, 0], b, 0.5)
      expect(x).toBeCloseTo(1, 12)
      expect(y).toBeCloseTo(-b, 12)
    }
    expect(() => dxfBulgePoint([0, 1], [0, 1], 1, 0.5)).toThrow()
  })
  it('validates variable-width vertices and duplicates', () => {
    const r = dxfRecords(createDxf({
      entities: [{
        type: 'LWPOLYLINE', continuous: true, thickness: 1,
        vertices: [{ x: 0, y: 1, id: 1, startWidth: 1, endWidth: 0, bulge: -2 }, { x: 2, y: 3, id: 2 }]
      }]
    }))[0]!
    const p = dxfLightweightPolyline(r)
    expect(p.vertices[0]!.endWidth).toBe(0)
    expect(p.continuous).toBe(true)
    r.groups.push({ code: 20, value: 3 })
    expect(() => dxfLightweightPolyline(r)).toThrow()
  })
  it('supports legacy implicit vertex type, thickness and tangent direction', () => {
    const d = createDxf({
      version: 'AC1009', entities: [
        { type: 'POLYLINE', kind: '3d', vertices: [[0, 1, 2], [0, 1, 5]], headerXY: [31, 42] },
        { type: 'POLYLINE', kind: '2d', vertices: [[0, 0], [1, 1]], vertexData: [{ flags: 2, tangent: 0 }, { bulge: -1 }] },
        { type: 'SHAPE', name: 'Mark', size: 2, position: [1, 2], rotation: 20, relativeScale: 0.8, oblique: 30, thickness: 3 }]
    })
    const [a, b, c] = dxfSequences(dxfRecords(d))
    const v = a!.children[0]!
    v.groups = v.groups.filter(g => g.code !== 70)
    expect(dxfPolyline(a!).kind).toBe('3d')
    expect(dxfPolyline(a!).headerXY).toEqual([31, 42])
    v.groups.push({ code: 70, value: 64 })
    expect(() => dxfPolyline(a!)).toThrow()
    expect(dxfPolyline(b!).vertexData![0]!.tangent).toBe(0)
    expect(dxfShape(c!.header).oblique).toBe(30)
  })
  it('rejects invalid face references and mesh counts', () => {
    for (const face of [[], [0], [1, 0, 2], [1, 2, 3, 4, 1], [1, -5]]) {
      expect(() => createDxf({ entities: [{ ...mesh, faces: [face] }] })).toThrow()
    }
    const grid: DxfPolyline = { type: 'POLYLINE', kind: 'mesh', vertices: mesh.vertices, m: 2, n: 2, closedN: true }
    expect(dxfPolyline(dxfSequences(dxfRecords(createDxf({ entities: [grid] })))[0]!).closedN).toBe(true)
    expect(() => createDxf({ entities: [{ ...grid, n: 3 }] })).toThrow()
  })
  it('rejects missing and conflicting style definitions before appending', () => {
    const d = createDxf()
    const old = writeDxf(d)
    expect(() => appendDxfEntity(d, wall)).toThrow()
    expect(writeDxf(d)).toEqual(old)
    expect(() => createDxf({ mlineStyles: [style, style] })).toThrow()
    expect(() => createDxf({ mlineStyles: [style], entities: [{ ...wall, elementCount: 1 }] })).toThrow()
    expect(() => createDxf({ version: 'AC1009', mlineStyles: [style] })).toThrow()
  })
})
