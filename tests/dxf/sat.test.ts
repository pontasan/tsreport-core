import { describe, it, expect } from 'vitest'
import {
  readSatText, writeSatText, dxfSat, dxfSatStorage, setDxfSat, dxfSatTopology, createSatPrism,
  createDxf, readDxf, writeDxf, dxfRecords, dxfModeler, dxfSurface, dxfProxyGraphics, setDxfProxyGraphics,
  type DxfPoint, type DxfSatDocument, type DxfSatToken
} from '../../src/index.js'

const outline = [[0, 0], [5, 0], [5, 2], [0, 2]] as const
const sample = [
  '700 0 1 0 ',
  '@3 DXF @3 SAT @0 ',
  '1 0.000001 1e-10',
  '-0 item $1 -0 @7 a# {b}c { sub',
  ' 4.20e+1 @0 } #',
  '-1 other $-1 #',
  'End-of-ACIS-data '
].join('\n')
function load(v: DxfSatDocument) {
  return createDxf({ version: 'AC1024', entities: [{ type: '3DSOLID', ...dxfSatStorage(v), history: '0' }] })
}
describe('SAT record and field grammar', () => {
  it('retains whitespace, signed zero, counted strings, line breaks and numbered records', () => {
    const doc = readSatText(sample)
    expect(doc.header.source).toMatchObject({ producer: 'DXF', system: 'SAT', date: '', resolution: 1e-6 })
    const a = doc.records[0]!
    expect(a.sequence).toBe(0)
    expect(a.tokens[1]).toMatchObject({ kind: 'number', value: -0 })
    expect(a.tokens[2]).toMatchObject({ kind: 'string', value: 'a# {b}c' })
    expect(a.tokens[5]).toMatchObject({ kind: 'number', value: 42 })
    expect(writeSatText(structuredClone(doc))).toBe(sample)
    a.tokens[2] = { kind: 'string', value: 'more # $2' }
    doc.header.source!.date = 'date'
    expect(writeSatText(doc)).toContain('@9 more # $2')
    expect(readSatText(writeSatText(doc)).header.source!.date).toBe('date')
  })
  it('preserves short headers and updates a nonzero record count', () => {
    const data = readSatText('106 1 1 0\npoint $-1 1 2 3 #')
    expect(data.header.source).toBeUndefined()
    data.records.push({ type: 'point', tokens: [{ kind: 'reference', value: -1 }] })
    expect(writeSatText(data)).toBe('106 2 1 0\npoint $-1 1 2 3 #\npoint $-1 #')
  })
  it.each(['106 2 1 0\na #', '106 0 1 0\na #', '106 1 1 0\na $1 #', '106 1 1 0\na $-2 #', '106 1 1 0\na { #',
    '106 1 1 0\na } #', '106 1 1 0\na @9 short #', '106 1 1 0\na 1', '700 1 1 0\na #', sample + 'z'])('rejects malformed SAT %s', text => {
      expect(() => readSatText(text)).toThrow()
    })
  it('splits long encoded strings and keeps control escape text distinct from syntax', () => {
    const doc = readSatText(sample)
    const value = 'AC^ '.repeat(165)
    doc.records[0]!.tokens[2] = { kind: 'string', value }
    const d = load(doc)
    expect(dxfRecords(d)[0]!.groups.filter(g => g.code === 3)).toHaveLength(2)
    for (const format of ['ascii', 'binary'] as const) {
      const r = dxfRecords(readDxf(writeDxf(d, { format })))[0]!
      expect(dxfSat(r).records[0]!.tokens[2]).toMatchObject({ kind: 'string', value })
      expect(dxfModeler(r).history).toBe('0')
    }
  })
  it('prevents field and record injection on output', () => {
    for (const t of [{ kind: 'reference', value: 99 }, { kind: 'number', value: NaN }, { kind: 'word', value: 'b # c' }, { kind: 'open' }, { kind: 'word', value: '$2' }] as const) {
      const doc = readSatText(sample)
      doc.records[1]!.tokens.push(t)
      expect(() => writeSatText(doc)).toThrow()
    }
  })
})
describe('SAT creation and topology', () => {
  it('writes a sheet in an oblique plane with the requested length units', () => {
    const sat = createSatPrism([[0, 0, 2], [4, 0, 6], [4, 2, 6], [0, 2, 2]], undefined, 25.4)
    const doc = readSatText(writeSatText(sat)), g = dxfSatTopology(doc)
    expect(doc.header.recordCount).toBe(26)
    expect(doc.header.source!.units).toBe(25.4)
    expect(g.faces[0]!.doubleSided).toBe(true)
    expect(g.vertices[2]!.position).toEqual([4, 2, 6])
    expect(g.coedges.every(c => c.partner === -1)).toBe(true)
  })
  it.each([[0, 0, 2], [1, 0, -3], [-2, 1, 4]])('creates paired closed boundaries with extrusion %s,%s,%s', (x, y, z) => {
    const sat = createSatPrism(outline, [x, y, z])
    const reread = readDxf(writeDxf(load(sat), { format: 'binary' }))
    const g = dxfSatTopology(dxfSat(dxfRecords(reread)[0]!))
    expect(sat.records).toHaveLength(85)
    expect([g.bodies.length, g.lumps.length, g.shells.length, g.faces.length, g.loops.length, g.edges.length, g.vertices.length]).toEqual([1, 1, 1, 6, 6, 12, 8])
    expect(g.vertices.map(v => v.position)).toContainEqual([5 + x, 2 + y, z])
    for (const c of g.coedges) {
      const other = g.coedges.find(v => v.id === c.partner)!
      expect(other.partner).toBe(c.id)
      expect(other.reversed).toBe(!c.reversed)
    }
  })
  it('handles concave outlines and diagnoses invalid rings and directions', () => {
    const sat = createSatPrism([[0, 0], [5, 0], [5, 2], [2, 2], [2, 4], [0, 4]], [0, 0, 1])
    expect(dxfSatTopology(sat).faces).toHaveLength(8)
    const invalid: DxfPoint[][] = [[], [[0, 0], [0, 1]], [[0, 0], [1, 0], [1, 0], [0, 2]], [[0, 0], [2, 1], [0, 2], [3, 0]],
    [[0, 0], [2, 0], [1, 2, 1], [0, 1]], [[0, 0], [1, 1], [Infinity, 0]]]
    for (const ring of invalid) expect(() => createSatPrism(ring)).toThrow()
    expect(() => createSatPrism(outline, [1, 0])).toThrow()
  })
  it('detects invalid chains, reversed edge orientation, broken parent links and loops', () => {
    const original = createSatPrism(outline)
    const g = dxfSatTopology(original)
    function corrupt(id: number, index: number, token: DxfSatToken) {
      const sat = structuredClone(original)
      sat.records[id]!.tokens[index] = token
      expect(() => dxfSatTopology(sat)).toThrow()
    }
    corrupt(1, 1, { kind: 'reference', value: 1 })
    corrupt(g.coedges[0]!.id, 5, { kind: 'word', value: 'reversed' })
    corrupt(g.coedges[0]!.id, 2, { kind: 'reference', value: g.coedges[1]!.id })
    corrupt(g.edges[0]!.id, 1, { kind: 'reference', value: 0 })
    corrupt(2, 5, { kind: 'reference', value: -1 })
  })
  it('keeps later subclasses and extended data while invalidating cached graphics', () => {
    const doc = createDxf({
      version: 'AC1024', entities: [{
        type: 'PLANESURFACE', ...dxfSatStorage(createSatPrism(outline)),
        uIsolines: 3, vIsolines: 7, xdata: [{ application: 'Test', groups: [{ code: 1070, value: 1 }] }]
      }]
    })
    setDxfProxyGraphics(doc, dxfRecords(doc)[0]!, { sizeCode: 160, commands: [{ type: 1, data: Uint8Array.of(1, 2) }] })
    const r = dxfRecords(doc)[0]!
    const sat = dxfSat(r)
    sat.header.source!.producer = 'Geometry'
    setDxfSat(doc, r, sat)
    const updated = dxfRecords(doc)[0]!
    expect(dxfProxyGraphics(updated)).toBeUndefined()
    expect(dxfSat(updated).header.source!.producer).toBe('Geometry')
    expect(dxfSurface(updated)).toMatchObject({ type: 'PLANESURFACE', vIsolines: 7, xdata: [{ application: 'Test' }] })
    expect(() => setDxfSat(doc, r, sat)).toThrow(/Stale/)
  })
})
