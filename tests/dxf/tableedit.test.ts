import { describe, it, expect } from 'vitest'
import {
  createDxf, dxfRecords, dxfBlocks, dxfTable, dxfText, dxfValue, dxfHandles, writeDxf, readDxf, setDxfTableText, dxfTableLinks, dxfTableContent,
  dxfTableContentFields, dxfTableGeometryData, dxfTableGeometryFields, dxfProxyGraphics, dxfProxyGraphicsFields, setDxfProxyGraphics,
  type DxfGroup, type DxfTable, type DxfTableStyle, type DxfTableContent, type DxfTableGeometryData, type DxfDocument, type DxfRecord, type DxfTableFormat
} from '../../src/index.js'
const row = { height: 3, alignment: 5 }
const style: DxfTableStyle = { description: 'List', flags: 0, flow: 0, horizontalMargin: 1, verticalMargin: 1, suppressTitle: false, suppressHeader: true, title: row, header: row, data: row }
const table: DxfTable = {
  type: 'ACAD_TABLE', style: 'List', position: [7, 8], rowHeights: [7, 6], columnWidths: [18, 12],
  cells: [{ kind: 'text', text: 'Same', colSpan: 2 }, { kind: 'text' }, { kind: 'text', text: 'Same' }, { kind: 'text' }]
}
const format: DxfTableFormat = {
  overrides: 2, mergeFlags: 0, background: 257, layout: 1,
  content: { overrides: 1, flags: 0, dataType: 4, unitType: 0, format: '', rotation: 0, scale: 1, alignment: 5, color: 0, textStyle: '0', height: 3 },
  margins: [1, 2, 3, 4, 5, 6], grid: [{ edges: 32, overrides: 1, lineStyle: 1, color: 2, weight: 25, lineType: '0', visibility: 0, spacing: 2 }]
}
const content: DxfTableContent = {
  name: 'Schedule', description: '', styleHandle: 'A', fields: ['D'], format, columns: [{ width: 18, name: 'Part' }, { width: 12, name: 'Count' }],
  rows: [{ height: 7, cells: [{ items: [{ kind: 'value', value: { code: 1, dataType: 4, value: 'ROW' } }] }, { items: [] }] },
  {
    height: 6, cells: [{ items: [{ kind: 'field', handle: 'D' }, { kind: 'block', handle: 'E', attributes: [{ definition: 'F', index: 1, text: 'OK' }] }] },
    { items: [{ kind: 'value', value: { code: 91, dataType: 1, value: 3, extended: { format: '000', display: '003', unitType: 0, flags: 2 } }, format: format.content }], link: { rows: 1, columns: 1, flags: 0, handle: 'BC' } }]
  }],
  merges: [{ top: 0, left: 0, bottom: 0, right: 1 }]
}
function make(version: 'AC1015' | 'AC1032' = 'AC1032') { return createDxf({ version, tableStyles: [{ name: 'List', style }], entities: [table] }) }
const source = (doc: DxfDocument) => dxfRecords(doc)[0]!
const labels = (d: DxfDocument) => dxfBlocks(d).find(b => b.name === dxfTable(source(d)).blockName)!.records.filter(r => r.type === 'MTEXT')
function record(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }
describe('DXF linked table content', () => {
  it('keeps separate values, attributes, style overrides, positions and format delimiters', () => {
    const fields = dxfTableContentFields(content)
    const result = dxfTableContent(record('TABLECONTENT', fields))
    expect(result).toMatchObject(content)
    expect(dxfTableContentFields(result)).toEqual(fields)
    expect(() => dxfTableContent(record('TABLECONTENT', fields.filter(g => g.value !== 'GRIDFORMAT_END')))).toThrow()
    expect(() => dxfTableContent(record('TABLECONTENT', fields.filter(g => g.value !== 'LINKEDTABLEDATAROW_END')))).toThrow()
  })
  it('rejects overlaps, out-of-range merges and inconsistent row lengths', () => {
    expect(() => dxfTableContentFields({ ...content, merges: [...content.merges, ...content.merges] })).toThrow()
    expect(() => dxfTableContentFields({ ...content, columns: content.columns.slice(1) })).toThrow()
    expect(() => dxfTableContentFields({ ...content, merges: [{ top: 1, left: 0, bottom: 2, right: 1 }] })).toThrow()
  })
  it('reads multiple cached items and checks geometry sizes', () => {
    const item = { topLeft: [1, -2, 0] as const, anchor: [3, -4, 0] as const, width: 4, height: 3, contentWidth: 4, contentHeight: 3, flags: 1 }
    const geometry: DxfTableGeometryData = { rows: 1, columns: 1, cells: [{ flags: 3, width: 10, height: 9, handle: '0', items: [item, item] }] }
    const g = dxfTableGeometryFields(geometry)
    expect(dxfTableGeometryData(record('TABLEGEOMETRY', g))).toEqual(geometry)
    expect(() => dxfTableGeometryData(record('TABLEGEOMETRY', g.slice(0, -1)))).toThrow()
    expect(() => dxfTableGeometryFields({ ...geometry, rows: 2 })).toThrow()
  })
})
describe('DXF table edits', () => {
  for (const version of ['AC1015', 'AC1032'] as const) it('changes only the selected cells for ' + version, () => {
    const d = make(version)
    const old = labels(d).map(r => dxfValue(r, 5))
    const long = '番号'.repeat(123) + '🌐'
    const rec = source(d)
    setDxfTableText(d, rec, [{ row: 1, column: 0, text: long }, { row: 1, column: 1, text: 'added' }])
    expect(() => setDxfTableText(d, rec, [{ row: 0, column: 0, text: 'stale' }])).toThrow()
    for (const format of ['ascii', 'binary'] as const) {
      const copy = readDxf(writeDxf(d, { format }))
      expect(labels(copy).map(dxfText)).toEqual(['Same', long, 'added'])
      expect(labels(copy).slice(0, 2).map(r => dxfValue(r, 5))).toEqual(old)
      expect(dxfTable(source(copy)).cells[2]?.text).toBe(long)
      expect(dxfTableLinks(copy, source(copy))).toEqual({})
      expect(() => dxfHandles(copy)).not.toThrow()
      setDxfTableText(copy, source(copy), [{ row: 0, column: 0, text: '' }])
      expect(labels(copy).map(dxfText)).toEqual([long, 'added'])
    }
  })
  it('rejects a mismatched anonymous picture without partial edits', () => {
    const d = make()
    labels(d)[1]!.groups.find(g => g.code === 1)!.value = 'Other'
    const before = writeDxf(d)
    expect(() => setDxfTableText(d, source(d), [{ row: 0, column: 0, text: 'A' }, { row: 1, column: 0, text: 'B' }])).toThrow()
    expect(writeDxf(d)).toEqual(before)
  })
  it('rejects covered slots, duplicate writes and invalid coordinates', () => {
    const d = make(), before = writeDxf(d)
    for (const [row, column] of [[0, 1], [2, 0], [-1, 0], [0, 0.5]] as const) expect(() => setDxfTableText(d, source(d), [{ row, column, text: 'X' }])).toThrow()
    expect(() => setDxfTableText(d, source(d), [{ row: 0, column: 0, text: 'Same' }, { row: 0, column: 0, text: 'B' }])).toThrow()
    expect(writeDxf(d)).toEqual(before)
  })
  it('updates repeated cell values at scale', () => {
    const n = 60
    const d = createDxf({ tableStyles: [{ name: 'List', style }], entities: [{ ...table, rowHeights: Array(n).fill(6), columnWidths: Array(n).fill(10), cells: Array(n * n).fill({ kind: 'text', text: 'a' }) }] })
    setDxfTableText(d, source(d), Array.from({ length: n * n }, (_, i) => ({ row: Math.floor(i / n), column: i % n, text: String(i) })))
    expect(labels(d).map(dxfText)).toEqual(Array.from({ length: n * n }, (_, i) => String(i)))
  })
})
describe('DXF cached graphics', () => {
  for (const version of ['AC1015', 'AC1032'] as const) it('preserves command boundaries, removing stale caches on edit in ' + version, () => {
    const doc = make(version)
    const graphics = { sizeCode: version === 'AC1015' ? 92 as const : 160 as const, commands: [{ type: 18, data: new Uint8Array(132).fill(1) }, { type: 0xffffffff, data: new Uint8Array(0) }] }
    setDxfProxyGraphics(doc, source(doc), graphics)
    const copy = readDxf(writeDxf(doc, { format: 'binary' }))
    expect(dxfProxyGraphics(source(copy))).toEqual(graphics)
    setDxfTableText(copy, source(copy), [{ row: 0, column: 0, text: 'Same' }])
    expect(dxfProxyGraphics(source(copy))).toEqual(graphics)
    setDxfTableText(copy, source(copy), [{ row: 0, column: 0, text: 'Updated' }])
    expect(dxfProxyGraphics(source(copy))).toBeUndefined()
    expect(dxfTable(source(copy)).cells[0]?.text).toBe('Updated')
    setDxfProxyGraphics(doc, source(doc), null)
    expect(dxfProxyGraphics(source(doc))).toBeUndefined()
  })
  it('rejects truncated commands and inconsistent counts', () => {
    const fields = dxfProxyGraphicsFields({ sizeCode: 92, commands: [{ type: 6, data: Uint8Array.of(1, 2, 3, 4) }] })
    for (const offset of [0, 4, 8]) {
      const bytes = (fields[1]!.value as Uint8Array).slice()
      bytes[offset] = 0
      expect(() => dxfProxyGraphics(record('LINE', [{ code: 100, value: 'AcDbEntity' }, fields[0]!, { code: 310, value: bytes }]))).toThrow()
    }
  })
})

