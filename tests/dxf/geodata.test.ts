import { describe, expect, it } from 'vitest'
import {
  appendDxfGeoData, createDxf, dxfClasses, dxfDictionaryIndex, dxfGeoData, dxfGeoDataFields, dxfGeoDataRecord,
  dxfGeoMeshPoint, dxfHandles, dxfLocalGridPoint, dxfObjectLinks, dxfTables, dxfValue, readDxf, setDxfGeoData, writeDxf,
  type DxfDocument, type DxfGeoData, type DxfGroup, type DxfGeoMesh, type DxfRecord
} from '../../src/index.js'

const mesh: DxfGeoMesh = {
  points: [
    { source: [0, 0], target: [8, 10] }, { source: [4, 0], target: [10, 10] },
    { source: [0, 8], target: [8, 6] }, { source: [4, 8], target: [12, 8] }],
  faces: [[0, 1, 2], [2, 3, 1]]
}
const common = {
  type: 'GEODATA', host: '1F', design: [10, 20, 3], up: [0, 0, 1], geoRss: 'tag', observationFrom: 'A',
  observationTo: 'B', observationCoverage: 'wide', ...mesh
} as const
const scale = { method: 2, userScale: 2, projectionRadius: 1000, seaLevelElevation: 250, seaLevelCorrection: true } as const
const modern: DxfGeoData = {
  ...common, ...scale, version: 3, definition: 'A'.repeat(249) + '𝄞測量\n' + 'B'.repeat(320),
  coordinateType: 1, reference: [1000, 5000, 40], north: [3, 4], horizontalScale: 0.5, horizontalUnits: 0, verticalScale: 2, verticalUnits: 0
}
const old: DxfGeoData = {
  ...common, version: 1, definition: 'WKT', description: 'Old', datum: 'D', flags: 3,
  latitude: 45, longitude: -70, elevation: 100, second: [0, 0, 0], northAngle: 90, drawingScale: [1, 2, 3], mapUnits: 2, units: 6,
  grid: {
    ...scale, marker: 'CIVIC3D', enabled: true, local: [1, 2], grid: [3, 4], localNumber: 5, gridNumber: 6,
    useRotationPoints: true, localRotation: [3, 2], gridRotation: [0, 3], angle: 12, azimuth: 31
  }
}

function block(doc: DxfDocument) {
  return dxfTables(doc).find(t => t.name === 'BLOCK_RECORD')!.records[0]!
}
function record(groups: DxfGroup[]): DxfRecord {
  return { type: 'GEODATA', start: 0, end: groups.length, groups }
}
describe('DXF georeferencing', () => {
  for (const [version, data] of [['AC1021', old], ['AC1024', { ...modern, version: 2 }], ['AC1027', modern], ['AC1032', modern]] as const) {
    for (const format of ['ascii', 'binary'] as const) {
      it('links and edits ' + version + ' ' + format, () => {
        const doc = createDxf({ version })
        expect(dxfGeoDataRecord(doc, block(doc))).toBeUndefined()
        const g = { ...data, host: String(dxfValue(block(doc), 5)) }
        const id = appendDxfGeoData(doc, block(doc), g)
        const saved = readDxf(writeDxf(doc, { format }))
        const r = dxfGeoDataRecord(saved, block(saved))!
        expect(dxfValue(r, 5)).toBe(id)
        expect(dxfDictionaryIndex(saved).issues).toEqual([])
        expect(dxfObjectLinks(r).owner).toBe(dxfObjectLinks(block(saved)).extension)
        expect(dxfClasses(saved).find(c => c.name === 'GEODATA')).toMatchObject({ instances: 1, proxyFlags: 4095 })
        expect(dxfGeoData(r)).toEqual(g)
        const next = { ...g, observationFrom: 'new', definition: 'Update', faces: [], points: [] }
        setDxfGeoData(saved, r, next)
        expect(() => setDxfGeoData(saved, r, g)).toThrow(/Stale/)
        const edit = readDxf(writeDxf(saved, { format }))
        expect(dxfGeoData(dxfHandles(edit).get(id)!)).toEqual(next)
        expect(() => appendDxfGeoData(edit, block(edit), next)).toThrow(/Duplicate/)
      })
    }
  }
  it('keeps version-specific codes distinct and preserves irregular splitting and field order', () => {
    const a = dxfGeoDataFields(old)
    expect(a.filter(g => [40, 41, 52, 92, 303].includes(g.code)).map(g => g.value)).toEqual([45, -70, 90, 'Old', 4])
    expect(a.filter(g => [12, 13].includes(g.code)).map(g => g.value)).toEqual([0, 8, 4, 10, 0, 8, 4, 12])
    expect(a.filter(g => [3, 4].includes(g.code)).map(g => g.value)).toEqual(['CIVIC3D_DATA_BEGIN', 'CIVIC3D_DATA_END'])
    const b = dxfGeoDataFields(modern)
    expect(b.filter(g => g.code === 303).map(g => String(g.value).length)).toEqual([249, 250])
    expect(b.filter(g => [40, 41, 92, 93].includes(g.code)).map(g => g.value)).toEqual([0.5, 2, 0, 4])
    const groups = dxfGeoDataFields({ ...modern, definition: 'long text', definitionParts: ['lo', 'ng ', 'text'] })
    groups.splice(2, 0, ...groups.splice(3, 1))
    const g = dxfGeoData(record(groups))
    expect(g.order).toBeDefined()
    expect(g.definition).toBe('long text')
    expect(dxfGeoDataFields(g)).toEqual(groups)
    expect(() => dxfGeoDataFields({ ...g, faces: [] })).toThrow(/order/)
  })
  it('rejects missing tags, corrupt mesh counts, foreign hosts and mismatched versions atomically', () => {
    for (const [code, value] of [[93, 999999999], [96, -1], [97, 4], [98, 0], [99, 0], [90, 4], [294, 1], [95, 0]] as const) {
      const groups = dxfGeoDataFields(modern)
      groups.find(g => g.code === code)!.value = value
      expect(() => dxfGeoData(record(groups))).toThrow()
    }
    const groups = dxfGeoDataFields(old)
    groups.pop()
    expect(() => dxfGeoData(record(groups))).toThrow(/field 4/)
    const doc = createDxf({ version: 'AC1021' })
    const before = writeDxf(doc)
    expect(() => appendDxfGeoData(doc, block(doc), { ...old, host: 'FF' })).toThrow(/host/)
    expect(() => appendDxfGeoData(doc, block(doc), { ...modern, host: String(dxfValue(block(doc), 5)) })).toThrow(/AC1027/)
    expect(writeDxf(doc)).toEqual(before)
  })
  it('maps east and north, altitude and local ground distances independently', () => {
    expect(dxfLocalGridPoint(modern, [10, 20, 3])).toEqual([1000, 5000, 40])
    expect(dxfLocalGridPoint(modern, [14, 17, 6])).toEqual([1004, 5000, 46])
    expect(dxfLocalGridPoint(modern, [13, 24, 3])).toEqual([1000, 5004, 40])
    expect(dxfLocalGridPoint(modern, [1004, 5000, 46], { inverse: true })).toEqual([14, 17, 6])
    expect(dxfLocalGridPoint(modern, [14, 17, 6], { referenceUnits: [2, 3] })).toEqual([1002, 5000, 42])
    if (!('north' in modern)) throw new Error()
    for (const method of [3, 4] as const) {
      expect(() => dxfLocalGridPoint({ ...modern, method }, [10, 20])).toThrow(/grid factor/)
      expect(dxfLocalGridPoint({ ...modern, method }, [14, 17, 6], { gridFactor: 3 })).toEqual([1006, 5000, 46])
    }
    expect(() => dxfLocalGridPoint({ ...modern, north: [0, 0] }, [0, 0])).toThrow()
    expect(() => dxfLocalGridPoint({ ...modern, up: [1, 0, 0] }, [0, 0])).toThrow()
    expect(() => dxfLocalGridPoint(old, [0, 0])).toThrow()
  })
  it('interpolates both windings, shared edges and inverse mesh coordinates', () => {
    expect(dxfGeoMeshPoint(mesh, [1, 2])).toEqual([8.5, 9])
    expect(dxfGeoMeshPoint(mesh, [3, 6])).toEqual([10.5, 8])
    expect(dxfGeoMeshPoint(mesh, [2, 4])).toEqual([9, 8])
    expect(dxfGeoMeshPoint(mesh, [10.5, 8], true)).toEqual([3, 6])
    expect(dxfGeoMeshPoint(mesh, [2, -0.1])).toBeUndefined()
    expect(dxfGeoMeshPoint({ ...mesh, faces: [] }, [0, 0])).toBeUndefined()
    expect(() => dxfGeoMeshPoint({ ...mesh, faces: [[0, 1, 4]] }, [0, 0])).toThrow(/Missing/)
    expect(() => dxfGeoMeshPoint({ ...mesh, faces: [[0, 1, 1]] }, [0, 0])).toThrow(/Degenerate/)
    expect(() => dxfGeoMeshPoint({ ...mesh, faces: [[0, 1, 2], [0, 1, 3]] }, [2, 1])).toThrow(/Ambiguous/)
  })
})
