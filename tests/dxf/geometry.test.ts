import { describe, it, expect } from 'vitest'
import {
  dxfHeader, dxfVariable, setDxfVariable, appendDxfEntity, createDxf, dxfClasses, dxfClassGroups, dxfHatch, dxfMesh, dxfRecords,
  dxfValue, readDxf, writeDxf, type DxfEntity, type DxfHatch, type DxfMesh,
} from '../../src/index.js'

const mesh: DxfMesh = {
  type: 'MESH', vertices: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 1]],
  faces: [[0, 1, 2], [2, 3, 0]], edges: [[0, 2]], creases: [1],
  blendCrease: true, subdivision: 2,
}
const hatch: DxfHatch = {
  type: 'HATCH', name: 'PATTERN', style: 1, elevation: 7, extrusion: [0, 1, 0],
  paths: [
    { vertices: [{ x: 0, y: 0, bulge: 1 }, { x: 12, y: 0, bulge: 1 }], flags: 3, closed: true, sources: ['FA'] },
    {
      edges: [
        { kind: 'line', start: [1, 0], end: [1, 1] },
        { kind: 'arc', center: [2, 1], radius: 1, startAngle: 180, endAngle: 0, ccw: false },
        { kind: 'ellipse', center: [4, 1], majorAxis: [1, 0], ratio: 0.5, startAngle: 180, endAngle: 0, ccw: true },
        {
          kind: 'spline', degree: 2, controls: [[5, 1], [4, 0], [1, 0]], weights: [1, 0.75, 1],
          knots: [0, 0, 0, 1, 1, 1], rational: true, periodic: false, fit: [], startTangent: [-1, -1], endTangent: [-1, 0]
        },
      ], flags: 0, sources: ['BB', 'CC']
    },
  ],
  pattern: { angle: 30, scale: 2, double: true, lines: [{ angle: 60, base: [5, 6], offset: [-1, 2], dashes: [2, 0, -1] }] },
  seeds: [[1, 0]], pixelSize: 0.25, associative: true, patternType: 2,
}

function record(entity: DxfEntity, format: 'binary' | 'ascii') {
  return dxfRecords(readDxf(writeDxf(createDxf({ entities: [entity], format }))))[0]!
}

describe('Structured DXF records', () => {
  it.each(['binary', 'ascii'] as const)('preserves ordered loops, references, dash sequences and tangents in %s', format => {
    const r = record(hatch, format)
    expect(dxfHatch(r)).toEqual(hatch)
    expect(r.groups.filter(g => g.code === 97).map(g => g.value)).toEqual([1, 0, 2])
    expect(r.groups.filter(g => g.code >= 43 && g.code <= 46).map(g => g.value)).toEqual([5, 6, -1, 2])
    r.groups.find(g => g.code === 79)!.value = 4
    expect(() => dxfHatch(r)).toThrow(/49/)
  })

  it('distinguishes a missing spline fit count from the source count', () => {
    const r = record({
      type: 'HATCH', paths: [{
        edges: [
          { kind: 'spline', degree: 1, controls: [[0, 0], [1, 0]], knots: [0, 0, 1, 1] },
        ], sources: ['2A']
      }]
    }, 'ascii')
    expect(dxfHatch(r).paths[0]!.sources).toEqual(['2A'])
    r.groups.find(g => g.code === 97)!.value = 2
    expect(() => dxfHatch(r)).toThrow(/330/)
  })

  it('uses distinct polygon fill and gradient color codes', () => {
    const data: DxfHatch = {
      type: 'MPOLYGON', paths: [{ vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] }],
      fillColor: 2, offset: [2, 3], gradient: {
        name: 'LINEAR', angle: 0.7, shift: 0.6,
        singleColor: false, tint: 0.2, stops: [{ position: 0, index: 1, rgb: 0xff0000 }, { position: 1, index: 5, rgb: 255 }]
      },
    }
    const r = record(data, 'binary')
    expect(dxfHatch(r)).toMatchObject(data)
    expect(r.groups.filter(g => g.code === 63).map(g => g.value)).toEqual([2, 1, 5])
    r.groups.find(g => g.code === 453)!.value = 0
    expect(() => dxfHatch(r)).toThrow(/stop count/)
    expect(() => createDxf({ version: 'AC1015', entities: [data] })).toThrow(/gradient/)
  })

  it('counts face list integers, excludes proxy groups and validates topology', () => {
    const r = record(mesh, 'binary')
    expect(dxfValue(r, 93)).toBe(8)
    r.groups.splice(2, 0, { code: 92, value: 123 })
    expect(dxfMesh(r)).toMatchObject(mesh)
    r.groups.find(g => g.code === 93)!.value = 7
    expect(() => dxfMesh(r)).toThrow(/face/)
    expect(() => record({ ...mesh, faces: [[0, 1, 4]] }, 'ascii')).toThrow(/range/)
    expect(() => record({ ...mesh, creases: [0, 0] }, 'ascii')).toThrow(/crease/)
    expect(() => createDxf({ version: 'AC1015', entities: [mesh] })).toThrow(/AC1018/)
  })

  it('retains legacy coordinate arity and preserves the original header code when editing', () => {
    const file = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1006\n9\n$EXTMAX\n10\n5\n20\n-4\n0\nENDSEC\n0\nEOF'
    const doc = readDxf(file)
    expect(dxfVariable(doc, '$EXTMAX')).toEqual([5, -4])
    setDxfVariable(doc, '$EXTMAX', [8, 9])
    expect(dxfHeader(doc, '$EXTMAX').map(g => g.code)).toEqual([10, 20])
    const current = createDxf()
    setDxfVariable(current, '$acadmaintver', 120)
    expect(dxfHeader(current, '$ACADMAINTVER')[0]!.code).toBe(90)
    setDxfVariable(current, '$XCLIPFRAME', 2)
    expect(dxfVariable(current, '$XCLIPFRAME')).toBe(2)
    setDxfVariable(current, '$EXTMIN', [1, 2, 3])
    expect(() => setDxfVariable(current, '$EXTMIN', [2, 3])).toThrow(/length/)
    expect(() => setDxfVariable(current, '$EXTMIN', 'point')).toThrow()
    expect(dxfVariable(current, '$EXTMIN')).toEqual([1, 2, 3])
    expect(() => setDxfVariable(current, '$USERI6', 0)).toThrow(/Unknown/)
  })

  it('retains signed bit patterns in legacy class declarations', () => {
    const entry = { name: 'ITEM', className: 'Item', application: 'APP', proxyFlags: -64511, wasProxy: true, isEntity: false }
    const data = createDxf({ version: 'AC1015', classes: [entry] })
    expect(dxfClasses(readDxf(writeDxf(data, { format: 'binary' })))).toEqual([entry])
  })

  it('maintains class declarations across blocks, model space, paper space and edits', () => {
    const d = createDxf({ blocks: [{ name: 'B', entities: [mesh] }], paperSpace: [mesh] })
    expect(dxfClasses(d)[0]!.instances).toBe(2)
    appendDxfEntity(d, mesh)
    expect(dxfClasses(d)[0]!.instances).toBe(3)
    const empty = createDxf()
    appendDxfEntity(empty, mesh)
    expect(dxfClasses(empty)[0]!.instances).toBe(1)
    const app = { name: 'CUSTOM ITEM', className: 'CustomItem', application: 'APP', proxyFlags: 1024, wasProxy: true, isEntity: true }
    const custom = createDxf({ classes: [app], entities: [{ type: 'CUSTOM', name: app.name, fields: [] }] })
    expect(dxfClassGroups({ ...app, instances: 1 })).toEqual(dxfRecords(custom, 'CLASSES')[0]!.groups)
    expect(() => createDxf({ classes: [app, app] })).toThrow(/Duplicate/)
    expect(() => createDxf({ classes: [app], version: 'AC1009' })).toThrow(/CLASSES/)
  })
})
