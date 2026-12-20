import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, appendDxfEntity, dxfRecords, dxfTables, dxfValue, dxfClasses, dxfHandles, dxfSections,
  dxfSurface, dxfSurfacePoint, dxfSurfaceFields, setDxfSurface, appendDxfLinkedModeler, dxfModeler, dxfModelerPayload, setDxfModelerPayload,
  dxfDataPayloads, dxfBinaryGroups, type DxfSweepOptions, type DxfSurface, type DxfDocument, type DxfGroup, type DxfRecord
} from '../../src/index.js'
const base = { storage: 'inline' as const, modelerVersion: 1, lines: ['a'.repeat(259), 'end'], uIsolines: 5, vIsolines: 7 }
const mat = [1, 0, 0, 1, 0, 2, 0, 3, 0, 0, 3, -4, 0, 0, 0, 1]
const profile = { idCode: 90 as const, classId: 35, size: 16, chunks: [Uint8Array.of(23, 42, 0xcc)] }
const sweep: DxfSweepOptions = {
  draftAngle: 0.1, draftStart: 4, draftEnd: 5, twist: 0.9, scale: 1.5, alignAngle: 2.4, sweepTransform: mat, pathTransform: mat,
  solid: false, alignment: 2, alignStart: true, bank: false, basePointSet: false, sweepComputed: true, pathComputed: false, reference: [1, 2, 3]
}
const items: (DxfSurface & { storage: 'inline' })[] = [
  { ...base, type: 'SURFACE' },
  { ...base, type: 'PLANESURFACE', xdata: [{ application: 'Shape', groups: [{ code: 1070, value: 2 }] }] },
  { ...base, type: 'EXTRUDEDSURFACE', profile, vector: [0, 0, 2], sweep },
  {
    ...base, type: 'REVOLVEDSURFACE', profile, axisPoint: [-4, 0, 1], axisVector: [0, 0, 1], angle: 3.14, startAngle: 1, transform: mat,
    draftAngle: 1, draftStart: 2, draftEnd: 3, twist: 4, solid: false, closeToAxis: true
  },
  { ...base, type: 'SWEPTSURFACE', profile, path: { ...profile, size: 3 }, transform: mat, pathMatrix: mat, sweep: { ...sweep, option71: 2 } },
  {
    ...base, type: 'LOFTEDSURFACE', transform: mat, loft: {
      profiles: [profile, { ...profile, idCode: 91 }, { ...profile, idCode: 92 }],
      normalType: 2, startAngle: 1, endAngle: 2, startMagnitude: 3, endMagnitude: 4, arcLength: false, noTwist: true, alignDirection: true,
      simple: false, closed: false, solid: true, ruled: true, virtualGuide: false
    }
  }
]
const linked = { storage: 'linked' as const, hasUid: false, uid: '{00000000-0000-0000-0000-000000000000}' }
const surface = { ...linked, type: 'SURFACE' as const, uIsolines: 3, vIsolines: 6 }
const bytes = Uint8Array.from({ length: 295 }, (_, i) => i)
const get = (doc: DxfDocument, id: string) => dxfHandles(doc).get(id)!
const row = (type: string, groups: DxfGroup[]): DxfRecord => ({ type, groups, start: 0, end: groups.length })
describe('Surface definitions', () => {
  it.each(['AC1018', 'AC1021', 'AC1024'] as const)('rebuilds typed geometry in %s', version => {
    const doc = createDxf({ version, entities: items })
    const id = appendDxfEntity(doc, items[2]!)
    expect(dxfClasses(doc).find(c => c.name === 'EXTRUDEDSURFACE')?.instances).toBe(2)
    expect(dxfTables(doc).find(t => t.name === 'APPID')!.records.some(r => dxfValue(r, 2) === 'Shape')).toBe(true)
    setDxfSurface(doc, get(doc, id), { ...items[2]!, uIsolines: 9 })
    for (const format of ['ascii', 'binary'] as const) {
      const saved = readDxf(writeDxf(doc, { format }))
      const rows = dxfRecords(saved)
      expect(rows.map(dxfSurface)).toEqual([...items, { ...items[2]!, uIsolines: 9 }])
      expect(rows[0]!.groups.some(g => g.code === 3)).toBe(true)
      expect(rows[4]!.groups.filter(g => g.code === 71).map(g => g.value)).toEqual([5, 2])
    }
  })
  it('applies row-major transforms and detects singular projection', () => {
    expect(dxfSurfacePoint(mat, [1, 2, 3])).toEqual([2, 7, 5])
    expect(dxfSurfacePoint(undefined, [4, 5])).toEqual([4, 5, 0])
    expect(dxfSurfacePoint([...mat.slice(0, 15), 2], [1, 2, 3])).toEqual([1, 3.5, 2.5])
    expect(() => dxfSurfacePoint([...mat.slice(0, 15), 0], [1, 2, 3])).toThrow(/infinity/)
    expect(() => dxfSurfacePoint([1], [1, 2])).toThrow()
  })
  it('checks profile length, class IDs, matrices, flags and subclass boundaries', () => {
    const e = items[2]!
    if (e.type !== 'EXTRUDEDSURFACE') throw new Error()
    expect(() => dxfSurfaceFields({ ...e, profile: { ...profile, size: 1000 } })).toThrow(/length/)
    expect(() => dxfSurfaceFields({ ...e, profile: { ...profile, idCode: 91 } })).toThrow(/ID/)
    expect(() => dxfSurfaceFields({ ...e, transform: [1, 2] })).toThrow(/matrix/)
    const g = dxfSurfaceFields(e)
    g.find(f => f.code === 290)!.value = 1
    expect(() => dxfSurface(row(e.type, g))).toThrow(/flag/)
    expect(() => dxfSurface(row(e.type, dxfSurfaceFields(e).slice(0, -1)))).toThrow()
    expect(() => createDxf({ version: 'AC1027', entities: [e] })).toThrow(/Inline/)
    expect(() => createDxf({ version: 'AC1015', entities: [e] })).toThrow(/Inline/)
  })
  it('rejects a damaged data size and a short matrix on input', () => {
    const r = items[3]!
    const g = dxfSurfaceFields(r)
    g.filter(f => f.code === 90)[1]!.value = 30000
    expect(() => dxfSurface(row(r.type, g))).toThrow(/length/)
    const short = dxfSurfaceFields(r)
    short.splice(short.findIndex(f => f.code === 42), 1)
    expect(() => dxfSurface(row(r.type, short))).toThrow(/42/)
  })
})
describe('Modeler links and data schemas', () => {
  it.each(['AC1027', 'AC1032'] as const)('writes linked models and updates one shape in %s', version => {
    const doc = createDxf({ version })
    const ids = ['BODY', '3DSOLID', 'REGION'].map(type => appendDxfLinkedModeler(doc, { type: type as 'BODY' | '3DSOLID' | 'REGION', ...linked }, bytes))
    const id = appendDxfLinkedModeler(doc, surface, bytes, { layer: 'Shapes' })
    const previous = get(doc, id)
    setDxfSurface(doc, previous, { ...surface, vIsolines: 11 }, bytes.slice(0, 2))
    expect(() => setDxfSurface(doc, previous, surface)).toThrow(/Stale/)
    setDxfModelerPayload(doc, get(doc, ids[1]!), bytes.slice(0, 127))
    for (const format of ['ascii', 'binary'] as const) {
      const saved = readDxf(writeDxf(doc, { format }))
      expect(dxfSections(saved).filter(s => s.name === 'ACDSDATA')).toHaveLength(1)
      expect(dxfRecords(saved, 'ACDSDATA').filter(r => r.type === 'ACDSSCHEMA')).toHaveLength(6)
      expect(dxfDataPayloads(saved).map(p => p.bytes.length)).toEqual([295, 127, 295, 2])
      expect(dxfSurface(get(saved, id))).toEqual({ ...surface, vIsolines: 11 })
      expect(dxfModelerPayload(saved, get(saved, id))!.bytes).toEqual(bytes.slice(0, 2))
      expect(dxfModeler(get(saved, ids[2]!))).toEqual({ type: 'REGION', ...linked })
      expect(dxfModelerPayload(saved, get(saved, ids[0]!))!.record.groups.filter(g => g.code === 310).map(g => g.value)).toEqual(dxfBinaryGroups(bytes).map(g => g.value))
    }
  })
  it('requires explicit data for a missing shape and avoids reusing orphaned data handles', () => {
    const doc = createDxf()
    const id = appendDxfEntity(doc, { type: 'CUSTOM', name: 'SURFACE', fields: dxfSurfaceFields(surface) })
    expect(dxfModelerPayload(doc, get(doc, id))).toBeUndefined()
    setDxfModelerPayload(doc, get(doc, id), bytes)
    const p = dxfDataPayloads(doc)[0]!
    const next = (parseInt(id, 16) + 1).toString(16).toUpperCase()
    p.record.groups.find(g => g.code === 320)!.value = next
    const other = appendDxfLinkedModeler(doc, surface, bytes)
    expect(other).not.toBe(next)
    expect(dxfModelerPayload(doc, get(doc, id))).toBeUndefined()
  })
  it('rejects stale, incompatible and ambiguous writes before committing', () => {
    const doc = createDxf()
    const id = appendDxfLinkedModeler(doc, surface, bytes)
    const before = writeDxf(doc)
    expect(() => setDxfSurface(doc, get(doc, id), items[0]!)).toThrow(/Incompatible/)
    expect(() => setDxfSurface(doc, get(doc, id), { ...surface, uIsolines: -1 }, bytes.slice(1))).toThrow()
    expect(() => appendDxfLinkedModeler(doc, { ...linked, type: '3DSOLID', history: 'FFFF' }, bytes)).toThrow(/history/)
    expect(() => appendDxfLinkedModeler(doc, surface, new Uint8Array())).toThrow()
    expect(writeDxf(doc)).toEqual(before)
    const p = dxfDataPayloads(doc)[0]!.record
    doc.groups.splice(p.end, 0, ...p.groups)
    const duplicate = writeDxf(doc)
    expect(() => setDxfModelerPayload(doc, get(doc, id), bytes)).toThrow(/Ambiguous/)
    expect(writeDxf(doc)).toEqual(duplicate)
  })
  it('refuses unknown schema layouts and invalid destination versions', () => {
    const doc = createDxf()
    appendDxfLinkedModeler(doc, surface, bytes)
    const first = dxfRecords(doc, 'ACDSDATA')[0]!
    first.groups.find(g => g.code === 90)!.value = 1
    const before = writeDxf(doc)
    expect(() => appendDxfLinkedModeler(doc, surface, bytes)).toThrow(/schema/)
    expect(writeDxf(doc)).toEqual(before)
    expect(() => appendDxfLinkedModeler(createDxf({ version: 'AC1024' }), surface, bytes)).toThrow(/AC1027/)
  })
})
