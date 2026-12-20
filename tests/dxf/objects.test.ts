import { describe, expect, it } from 'vitest'
import {
  createDxf, dxfClassGroups, dxfDataPayloads, dxfHatch, dxfModeler, dxfModelerPayload, dxfObjectData,
  dxfObjectFields, dxfRecords, dxfText, readDxf, setDxfDataPayload, setDxfObjectData, writeDxf,
  type DxfGroup, type DxfObjectData,
} from '../../src/index.js'

const matrix = [1, 0, 0, -5, 0, 1, 0, -6, 0, 0, 1, 0]
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
const table: [DxfObjectData, string][] = [
  [{ type: 'IDBUFFER', references: ['15', 'C'] }, '100\nAcDbIdBuffer\n330\n15\n330\nC\n'],
  [{ type: 'SPATIAL_INDEX', timestamp: 2450001.5 }, '100\nAcDbIndex\n40\n2450001.5\n100\nAcDbSpatialIndex\n'],
  [{
    type: 'RENDERENVIRONMENT', version: 1, fog: true, backgroundFog: false, color: [0, 128, 255],
    density: [2, 42], distance: [5, 90], useImage: false, image: ''
  },
    '100\nAcDbRenderEnvironment\n90\n1\n290\n1\n290\n0\n280\n0\n280\n128\n280\n255\n40\n2\n40\n42\n40\n5\n40\n90\n290\n0\n1\n\n'],
  [{
    type: 'RENDERGLOBAL', version: 2, procedure: 1, destination: 0, save: true, filename: 'a.png',
    width: 640, height: 480, presetsFirst: true, highInfo: false
  },
    '100\nAcDbRenderGlobal\n90\n2\n90\n1\n90\n0\n290\n1\n1\na.png\n90\n640\n90\n480\n290\n1\n290\n0\n'],
  [{
    type: 'SPATIAL_FILTER', boundary: [[1, 2], [3, 4]], normal: [0, 0, 1], origin: [0, 0, 0], enabled: true,
    front: 3, back: -5, inverseInsert: matrix, toClip: identity
  },
  '100\nAcDbFilter\n100\nAcDbSpatialFilter\n70\n2\n10\n1\n20\n2\n10\n3\n20\n4\n210\n0\n220\n0\n230\n1\n' +
  '11\n0\n21\n0\n31\n0\n71\n1\n72\n1\n40\n3\n73\n1\n41\n-5\n' + [...matrix, ...identity].map(n => '40\n' + n + '\n').join('')],
  [{ type: 'LAYER_FILTER', layers: ['A', 'X|B', 'A'] }, '100\nAcDbFilter\n100\nAcDbLayerFilter\n8\nA\n8\nX|B\n8\nA\n'],
  [{ type: 'LAYER_INDEX', timestamp: 2460001.5, entries: [{ layer: 'A', buffer: '9C', count: 7 }] },
    '100\nAcDbIndex\n40\n2460001.5\n100\nAcDbLayerIndex\n8\nA\n360\n9C\n90\n7\n'],
  [{ type: 'LAYER_INDEX', timestamp: 2460001.5, timestampInLayer: true, entries: [{ layer: 'B', buffer: 'AC', count: 0 }] },
    '100\nAcDbIndex\n100\nAcDbLayerIndex\n40\n2460001.5\n8\nB\n360\nAC\n90\n0\n'],
]

describe('DXF object fields from independent text', () => {
  for (const [expected, fields] of table) {
    it('edits ' + expected.type + ' without changing reactors, ownership or application data', () => {
      const prefix = '0\nSECTION\n2\nOBJECTS\n0\n' + expected.type + '\n5\n10\n102\n{ACAD_REACTORS\n330\n11\n102\n}\n330\n9\n'
      const original = readDxf(prefix + fields + '1001\nAPP\n1000\nkeep\n0\nENDSEC\n0\nEOF\n')
      const record = dxfRecords(original, 'OBJECTS')[0]!
      expect(dxfObjectData(record)).toEqual(expected)
      const first = record.groups.findIndex(g => g.code === 100)
      expect(dxfObjectFields(expected)).toEqual(record.groups.slice(first, -2))
      const modified: DxfObjectData = expected.type === 'SPATIAL_FILTER' ?
        { ...expected, boundary: [[2, 2], [4, 4], [1, 3]], enabled: false } : expected.type === 'IDBUFFER' ?
          { ...expected, references: ['15'] } : expected.type === 'RENDERGLOBAL' ? { ...expected, width: 320 } :
            expected.type === 'LAYER_FILTER' ? { ...expected, layers: ['Z'] } :
              expected.type === 'RENDERENVIRONMENT' ? { ...expected, fog: false } : { ...expected, timestamp: 2460000 }
      setDxfObjectData(original, record, modified)
      const output = readDxf(writeDxf(original, { format: 'binary' }))
      const saved = dxfRecords(output, 'OBJECTS')[0]!
      expect(saved.groups.slice(0, first)).toEqual(record.groups.slice(0, first))
      expect(saved.groups.slice(-2)).toEqual(record.groups.slice(-2))
      expect(dxfObjectData(saved)).toEqual(modified)
    })
  }

  it('rejects short matrices and incomplete render settings', () => {
    const filter = table[4]![0]
    if (filter.type !== 'SPATIAL_FILTER') throw new Error('Expected test filter')
    expect(() => dxfObjectFields({ ...filter, toClip: [1] })).toThrow(/matrices/)
    expect(() => dxfObjectFields({ ...filter, boundary: [[0, 0]] })).toThrow()
    const groups = dxfObjectFields(table[3]![0]).slice(0, -1)
    expect(() => dxfObjectData({ type: 'RENDERGLOBAL', groups, start: 0, end: groups.length })).toThrow(/290/)
  })

  it('handles encoded modeler line continuations with no interpretation of opaque data', () => {
    const lines = ['x'.repeat(256), 'a', 'b'.repeat(520)]
    for (const type of ['BODY', 'REGION', '3DSOLID'] as const) {
      const entity = { type, storage: 'inline' as const, modelerVersion: 1, lines }
      const doc = createDxf({ version: 'AC1015', entities: [entity] })
      const r = dxfRecords(readDxf(writeDxf(doc)))[0]!
      expect(r.groups.filter(g => g.code === 1 || g.code === 3).map(g => g.code)).toEqual([1, 3, 1, 1, 3, 3])
      expect(dxfModeler(r)).toEqual(entity)
      expect(() => createDxf({ version: 'AC1032', entities: [entity] })).toThrow(/Inline/)
    }
  })

  it('resolves linked modeler data by handle and attribute, updates lengths, and rejects stale handles', () => {
    const raw = '0\nSECTION\n2\nENTITIES\n0\n3DSOLID\n5\nA\n100\nAcDbModelerGeometry\n290\n0\n2\nID\n' +
      '100\nAcDb3dSolid\n350\nF\n0\nENDSEC\n0\nSECTION\n2\nACDSDATA\n'
    const part = (name: string, id: string) => '0\nACDSRECORD\n90\n0\n2\nAcDbDs::ID\n280\n10\n320\n' + id +
      '\n2\n' + name + '\n280\n15\n94\n2\n310\n0102\n'
    const doc = readDxf(raw + part('Thumbnail_Data', 'A') + part('ASM_Data', '00a') + '0\nENDSEC\n0\nEOF\n')
    const r = dxfRecords(doc)[0]!
    expect(dxfModeler(r)).toMatchObject({ type: '3DSOLID', storage: 'linked', history: 'F' })
    const item = dxfModelerPayload(doc, r)!
    expect(item.name).toBe('ASM_Data')
    const bytes = Uint8Array.from({ length: 280 }, (_, i) => i)
    setDxfDataPayload(doc, item.record, bytes)
    expect(() => setDxfDataPayload(doc, item.record, bytes)).toThrow(/Stale/)
    const saved = readDxf(writeDxf(doc, { format: 'binary' }))
    expect(dxfDataPayloads(saved).map(p => p.bytes)).toEqual([Uint8Array.of(1, 2), bytes])
    const size = saved.groups.find(g => g.code === 94)!
    size.value = 9
    expect(() => dxfDataPayloads(saved)).toThrow(/length/)
  })

  it('preserves inactive gradients and patterns in solid fills', () => {
    const doc = createDxf({
      entities: [{
        type: 'HATCH', solid: true, name: 'SOLID', paths: [{ vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] }],
        pattern: { angle: 45, scale: 1, lines: [] },
        gradient: {
          active: false, name: 'LINEAR', angle: 0, shift: 0, singleColor: false, tint: 0,
          stops: [{ position: 0, rgb: 255 }, { position: 1, rgb: 0 }]
        },
      }]
    })
    const r = dxfRecords(readDxf(writeDxf(doc)))[0]!
    expect(r.groups.find(g => g.code === 450)!.value).toBe(0)
    expect(dxfHatch(r)).toMatchObject({ solid: true, gradient: { active: false }, pattern: { angle: 45 } })
  })

  it('escapes embedded NUL in binary strings without confusing a literal escape', () => {
    const text = 'a\0\\U+0000'
    const doc = createDxf({ entities: [{ type: 'TEXT', text, height: 1, position: [0, 0] }] })
    const b = writeDxf(doc, { format: 'binary' })
    expect(dxfText(dxfRecords(readDxf(b))[0]!)).toBe(text)
    const groups: DxfGroup[] = dxfClassGroups({
      name: '', className: 'Transient', application: '', proxyFlags: 0,
      wasProxy: false, isEntity: false
    })
    expect(groups[1]).toEqual({ code: 1, value: '' })
  })
})
