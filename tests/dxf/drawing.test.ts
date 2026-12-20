import { describe, expect, it } from 'vitest'
import {
  appendDxfEntity, createDxf, dxfBlocks, dxfHandles, dxfHeader, dxfPoint, dxfRecords,
  dxfTables, dxfText, dxfThumbnail, dxfValue, dxfVersion, dxfVertices, dxfXData,
  readDxf, replaceDxfRecord, setDxfHeader, setDxfThumbnail, writeDxf,
  type DxfEntity, type DxfVersion,
} from '../../src/index.js'

const versions: DxfVersion[] = ['AC1006', 'AC1009', 'AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032']
const insert: DxfEntity = { type: 'INSERT', name: 'Part', position: [1, 2], scale: [-1, 2], rotation: 90 }
const line: DxfEntity = { type: 'LINE', start: [0, 0], end: [-1, 2, 3], layer: 'Edges' }
const circle: DxfEntity = { type: 'CIRCLE', radius: 5, center: [2, 1] }

describe('DXF drawing structure', () => {
  it.each(versions)('writes both encodings for %s with block, layer, model and paper references', version => {
    const doc = createDxf({
      version, blocks: [{ name: 'Part', entities: [line] }],
      entities: [insert, line], paperSpace: [circle],
    })
    for (const format of ['ascii', 'binary'] as const) {
      const copy = readDxf(writeDxf(doc, { format }))
      expect(copy.groups).toEqual(doc.groups)
      expect(dxfVersion(copy)).toBe(version)
      const [ref, edge, paper] = dxfRecords(copy)
      expect(dxfPoint(edge!, 11)).toEqual([-1, 2, 3])
      expect(dxfValue(paper!, 67)).toBe(1)
      const block = dxfBlocks(copy).find(b => b.name === dxfValue(ref!, 2))!
      expect(block.records[0]!.type).toBe('LINE')
      const tables = dxfTables(copy)
      expect(tables.find(t => t.name === 'LAYER')!.records.map(r => dxfValue(r, 2))).toContain('Edges')
      const handles = dxfHandles(copy)
      if (version >= 'AC1012') {
        for (const r of handles.values()) {
          for (const g of r.groups) {
            if ([330, 340, 350].includes(g.code) && g.value !== '0') expect(handles.has(String(g.value))).toBe(true)
          }
        }
        expect(dxfValue(edge!, 330)).not.toEqual(dxfValue(paper!, 330))
      }
      const seed = dxfHeader(copy, '$HANDSEED')[0]!.value
      const handle = appendDxfEntity(copy, { type: 'POLYLINE', vertices: [[0, 1], [4, 3, 2]], closed: true })
      expect(handle).toBe(seed)
      const saved = readDxf(writeDxf(copy))
      expect(dxfRecords(saved).slice(-4).map(r => r.type)).toEqual(['POLYLINE', 'VERTEX', 'VERTEX', 'SEQEND'])
      expect(dxfHandles(saved).size).toBe(handles.size + 4)
      expect(dxfHeader(saved, '$HANDSEED')[0]!.value).toBe((parseInt(handle, 16) + 4).toString(16).toUpperCase())
    }
  })

  it('distinguishes repeated vertex fields and joins Unicode text chunks', () => {
    const vertices = [{ x: 0, y: 0, bulge: 0.5 }, { x: 2, y: 3, startWidth: 4, endWidth: 2, id: 8 }, { x: 1, y: 6 }]
    const text = '日本語😀\\P'.repeat(100)
    const doc = createDxf({
      units: 4, entities: [
        { type: 'LWPOLYLINE', vertices, closed: true, trueColor: 0xaabbcc },
        { type: 'MTEXT', position: [1, 1], height: 2, width: 20, text },
        { type: 'HATCH', loops: [vertices] },
        { type: 'SPLINE', degree: 2, knots: [0, 0, 0, 1, 1, 1], controlPoints: [[1, 2], [3, 4], [4, 5]] },
        { type: 'ARC', center: [2, 1], radius: 1, startAngle: 350, endAngle: 20 },
        { type: 'RAY', origin: [1, 2], direction: [3, 4] },
        { type: 'ELLIPSE', center: [1, 2], majorAxis: [1, 2], ratio: 0.7 },
        { type: '3DFACE', corners: [[0, 0], [1, 0], [1, 1]] },
      ]
    })
    const records = dxfRecords(readDxf(writeDxf(doc)))
    expect(dxfVertices(records[0]!)).toEqual(vertices)
    expect(dxfText(records[1]!)).toBe(text)
    expect(dxfValue(records[2]!, 93)).toBe(3)
    expect(dxfPoint(records[3]!, 10, 1)).toEqual([3, 4, 0])
    expect(dxfValue(records[4]!, 100, 2)).toBe('AcDbArc')
    expect(dxfPoint(records[5]!, 11)).toEqual([0.6, 0.8, 0])
    expect(dxfValue(records[6]!, 42)).toBe(2 * Math.PI)
    expect(dxfPoint(records[7]!, 13)).toEqual([1, 1, 0])
  })

  it('edits raw application data, keeps nested lists, rejects stale records and mismatched thumbnails', () => {
    const doc = createDxf({
      entities: [{
        type: 'CUSTOM', name: 'APP_ENTITY', fields: [{ code: 100, value: 'AppData' }, { code: 310, value: Uint8Array.of(1, 2) }],
        extra: [{ code: 1001, value: 'APP' }, { code: 1002, value: '{' }, { code: 1000, value: 'value' }, { code: 1002, value: '}' },
        { code: 1001, value: 'SECOND' }, { code: 1071, value: -100 }],
      }]
    })
    const data = new Uint8Array(513).fill(56)
    setDxfThumbnail(doc, data)
    const copy = readDxf(writeDxf(doc, { format: 'binary' }))
    expect(dxfThumbnail(copy)).toEqual(data)
    copy.groups.find(g => g.code === 90 && g.value === data.length)!.value = 500
    expect(() => dxfThumbnail(copy)).toThrow(/length/)
    setDxfThumbnail(copy, null)
    expect(dxfThumbnail(copy)).toBeUndefined()
    const r = dxfRecords(copy)[0]!
    expect(dxfXData(r).map(a => a.application)).toEqual(['APP', 'SECOND'])
    expect(() => dxfXData({ ...r, groups: r.groups.slice(0, -3) })).toThrow(/Unclosed/)
    replaceDxfRecord(copy, r, [])
    expect(dxfRecords(copy)).toHaveLength(0)
    expect(() => replaceDxfRecord(copy, r, [])).toThrow(/Stale/)
    const empty = readDxf('0\nEOF')
    setDxfHeader(empty, '$INSUNITS', [{ code: 70, value: 1 }])
    setDxfHeader(empty, '$INSUNITS', [{ code: 70, value: 4 }])
    expect(dxfHeader(empty, '$INSUNITS')).toEqual([{ code: 70, value: 4 }])
  })

  it('rejects invalid references, unsupported version features and malformed shapes', () => {
    expect(() => createDxf({ entities: [insert] })).toThrow(/Undefined/)
    expect(() => createDxf({ blocks: [{ name: 'PART', entities: [insert] }] })).toThrow(/Circular/)
    expect(() => createDxf({ layers: [{ name: 'A' }, { name: 'a' }] })).toThrow(/Duplicate/)
    expect(() => createDxf({ version: 'AC1009', entities: [{ type: 'HATCH', loops: [] }] })).toThrow()
    const doc = createDxf()
    const before = writeDxf(doc)
    expect(() => appendDxfEntity(doc, insert)).toThrow(/Undefined/)
    expect(() => appendDxfEntity(doc, { type: 'CIRCLE', center: [1, 1], radius: -1 })).toThrow()
    expect(writeDxf(doc)).toEqual(before)
  })
})
