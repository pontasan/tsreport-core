import { describe, it, expect } from 'vitest'
import {
  readSab, writeSab, dxfSab, dxfSabTopology, setDxfSab, createSabPrism, createSatPrism, dxfSatTopology,
  appendDxfLinkedModeler, createDxf, dxfRecords, dxfDataPayloads, readDxf, writeDxf, dxfHandles, dxfProxyGraphics, setDxfProxyGraphics,
  type DxfSabDocument, type DxfSabToken
} from '../../src/index.js'

const profile = [[0, 0], [7, 0], [7, 4], [0, 4]] as const
const linked = { storage: 'linked' as const, hasUid: false, uid: '{00000000-0000-0000-0000-000000000000}' }
function sample(tokens: DxfSabToken[]): DxfSabDocument {
  return {
    signature: 'ACIS BinaryFile', version: 21800, recordCount: 0, entityCount: 1, flags: 12,
    producer: 'Writer', system: 'Test', date: '', units: 1, resolution: 1e-6, normalTolerance: 1e-10,
    records: [{ name: ['test', 'data'], tokens }], endMarker: 'End-of-ACIS-data'
  }
}
describe('SAB binary record grammar', () => {
  it('round trips every field width across sliced input buffers and reallocations', () => {
    const values: DxfSabToken[] = [
      { tag: 2, value: 255 }, { tag: 3, value: -32768 }, { tag: 4, value: 2147483647 }, { tag: 5, value: -1.25 }, { tag: 6, value: -0 },
      { tag: 7, value: '\0Test' }, { tag: 8, value: 'Å'.repeat(151) }, { tag: 9, value: 'x'.repeat(70000) }, { tag: 10 }, { tag: 11 },
      { tag: 12, value: 0 }, { tag: 12, value: -1 }, { tag: 14, value: 'type' }, { tag: 13, value: 'name' }, { tag: 15 }, { tag: 15 },
      { tag: 18, value: 'a'.repeat(8999) }, { tag: 16 }, { tag: 16 }, { tag: 19, value: [1, 2, 3] }, { tag: 20, value: [0, -1, 0] },
      { tag: 21, value: -9 }, { tag: 22, value: [1.5, 2.5] }, { tag: 23, value: -9223372036854775808n }
    ]
    const doc = sample(values), bytes = writeSab(doc)
    const view = new Uint8Array(bytes.length + 19)
    view.set(bytes, 7)
    const saved = readSab(view.subarray(7, 7 + bytes.length))
    expect(saved).toEqual(doc)
    expect(writeSab(saved)).toEqual(bytes)
  })
  it('handles wide header words, integer tags and variable-length strings', () => {
    const wide = {
      ...sample([{ tag: 4, value: 1n << 60n }, { tag: 21, value: -1n }, { tag: 23, value: 3n }, { tag: 12, value: 0 }, { tag: 9, value: 'abc' }, { tag: 18, value: 'xyz' }]),
      signature: 'ASM BinaryFile8' as const, flags: 0x8000000000000004n, terminatedMarker: true
    }
    const bytes = writeSab(wide), view = new DataView(bytes.buffer, bytes.byteOffset)
    expect(view.getBigUint64(31, true)).toBe(1n)
    expect(view.getBigUint64(39, true)).toBe(wide.flags)
    expect(bytes[47]).toBe(7)
    expect(readSab(bytes)).toEqual(wide)
  })
  it('preserves a packed end identifier and supports counted streams', () => {
    const packed = sample([])
    packed.markerComponents = ['End-of-ACIS-data']
    expect(readSab(writeSab(packed))).toEqual(packed)
    const doc = sample([])
    doc.endMarker = null
    doc.recordCount = 5
    const bytes = writeSab(doc)
    expect(readSab(bytes).recordCount).toBe(1)
    bytes[19] = 2
    expect(() => readSab(bytes)).toThrow(/count/)
  })
  it('rejects every truncated prefix of an end-marked stream and forbids trailing bytes', () => {
    const bytes = writeSab(sample([{ tag: 19, value: [1, 2, 3] }, { tag: 8, value: 'test' }]))
    for (let i = 0; i < bytes.length; i++)expect(() => readSab(bytes.subarray(0, i))).toThrow()
    expect(() => readSab(Uint8Array.from([...bytes, 17, 0]))).toThrow(/Trailing/)
    const bad = bytes.slice()
    bad[0] = 0
    expect(() => readSab(bad)).toThrow(/signature/)
    const unknown = bytes.slice()
    unknown[unknown.indexOf(19)] = 99
    expect(() => readSab(unknown)).toThrow(/tag/)
  })
  it('rejects invalid references, lengths, integers, coordinates and nested groups', () => {
    const cases: DxfSabToken[] = [
      { tag: 12, value: -2 }, { tag: 12, value: 1 }, { tag: 15 }, { tag: 16 }, { tag: 4, value: 2 ** 32 }, { tag: 5, value: 1e80 },
      { tag: 6, value: NaN }, { tag: 7, value: 'Å'.repeat(128) }, { tag: 8, value: 'x'.repeat(65536) }, { tag: 23, value: 1n << 63n }]
    for (const t of cases) expect(() => writeSab(sample([t]))).toThrow()
    const data = writeSab(sample([{ tag: 9, value: 'hi' }]))
    const pos = data.indexOf(9, 70)
    expect(pos).toBeGreaterThan(70)
    data.fill(255, pos + 1, pos + 5)
    expect(() => readSab(data)).toThrow(/Truncated/)
  })
  it('reads a text transform separately from numeric vectors', () => {
    const v = sample([{ tag: 12, value: -1 }, { tag: 4, value: -1 }, { tag: 18, value: '1 0 0 0 1 0 0 0 1 2 3 4 1 no_rotate no_reflect no_shear ' }])
    v.records[0]!.name = ['transform']
    expect(dxfSabTopology(readSab(writeSab(v))).transforms[0]!.translation).toEqual([2, 3, 4])
    v.records[0]!.tokens[2] = { tag: 18, value: '1 2 3' }
    expect(() => dxfSabTopology(v)).toThrow(/transform/)
  })
})
describe('Linked geometry', () => {
  it.each([21800, 22300] as const)('generates a planar region and closed prism for %i', version => {
    const doc = createDxf({ version: version === 21800 ? 'AC1027' : 'AC1032' })
    const region = createSabPrism(profile, undefined, version, 25.4)
    const box = createSabPrism(profile, [1, 0, -3], version, 25.4)
    const id = appendDxfLinkedModeler(doc, { ...linked, type: 'REGION' }, writeSab(region))
    const solid = appendDxfLinkedModeler(doc, { ...linked, type: '3DSOLID', history: '0' }, writeSab(box))
    for (const format of ['ascii', 'binary'] as const) {
      const d = readDxf(writeDxf(doc, { format })), map = dxfHandles(d)
      expect(dxfSab(d, map.get(id)!)).toEqual(region)
      const model = dxfSab(d, map.get(solid)!), g = dxfSabTopology(model)
      expect(model).toEqual(box)
      expect(g.faces).toHaveLength(6)
      expect(g.vertices.map(v => v.position)).toEqual(dxfSatTopology(createSatPrism(profile, [1, 0, -3])).vertices.map(v => v.position))
      expect(g.edges.map(e => e.endParameter).sort()).toEqual([...Array(4).fill(7), ...Array(4).fill(4), ...Array(4).fill(Math.sqrt(10))].sort())
      for (const c of g.coedges) expect(g.coedges.find(v => v.id === c.partner)?.partner).toBe(c.id)
    }
  })
  it('updates a single linked record and discards only its old graphics', () => {
    const doc = createDxf()
    const shape = createSabPrism(profile)
    const id = appendDxfLinkedModeler(doc, { ...linked, type: 'REGION' }, writeSab(shape))
    const other = appendDxfLinkedModeler(doc, { ...linked, type: 'REGION' }, writeSab(shape))
    const get = (key: string) => dxfHandles(doc).get(key)!
    setDxfProxyGraphics(doc, get(id), { sizeCode: 160, commands: [{ type: 1, data: Uint8Array.of(0) }] })
    const r = get(id), edited = dxfSab(doc, r)
    edited.producer = 'New'
    setDxfSab(doc, r, edited)
    expect(dxfProxyGraphics(get(id))).toBeUndefined()
    expect(dxfSab(doc, get(id)).producer).toBe('New')
    expect(dxfSab(doc, get(other))).toEqual(shape)
    expect(dxfDataPayloads(doc)).toHaveLength(2)
    expect(() => setDxfSab(doc, r, edited)).toThrow(/Stale/)
  })
  it('leaves an invalid replacement uncommitted', () => {
    const doc = createDxf()
    appendDxfLinkedModeler(doc, { ...linked, type: 'BODY' }, writeSab(createSabPrism(profile)))
    const r = dxfRecords(doc)[0]!, s = dxfSab(doc, r), before = writeDxf(doc)
    s.records[1]!.tokens.push({ tag: 12, value: 2000 })
    expect(() => setDxfSab(doc, r, s)).toThrow(/pointer/)
    expect(writeDxf(doc)).toEqual(before)
  })
})
