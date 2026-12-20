import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, appendDxfEntity, dxfRecords, dxfValue, dxfHandles, dxfClasses, dxfBlocks, dxfDictionary,
  dxfTable, dxfTableFields, dxfTableOwners, dxfTableGeometry, dxfLinkedTable, dxfTableStyles, dxfTableStyle, dxfTableStyleFields,
  dxfDataTable, dxfDataTableFields, setDxfDataTable, type DxfTableStyle, type DxfTable, type DxfDataTable, type DxfRecord, type DxfGroup
} from '../../src/index.js'

const data = { height: 2, alignment: 1 }
const style: DxfTableStyle = {
  description: 'Schedule', flags: 0, flow: 0, horizontalMargin: 2, verticalMargin: 1, suppressTitle: false, suppressHeader: false,
  title: { height: 4, alignment: 5 }, header: { height: 3, alignment: 5 }, data
}
const tableStyles = [{ name: 'Labels', style }]
const empty = { kind: 'text' } as const
const table: DxfTable = {
  type: 'ACAD_TABLE', position: [8, 9], style: 'labels', rowHeights: [10, 8, 6], columnWidths: [20, 30],
  cells: [{ kind: 'text', colSpan: 2, text: 'Items' }, empty, { kind: 'text', text: 'Name' }, { kind: 'text', text: 'Qty' }, { kind: 'text', text: 'Bolt' }, { kind: 'text', text: '12', alignment: 9 }]
}
const symbol = { name: 'Mark', base: [1, 1] as const, entities: [{ type: 'CIRCLE' as const, center: [2, 1] as const, radius: 1 }] }
const withSymbol: DxfTable = { ...table, cells: [...table.cells.slice(0, -1), { kind: 'block', blockName: 'mark', alignment: 5, autoFit: true }] }
function record(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }

describe('DXF table cells, anonymous pictures and style registration', () => {
  for (const version of ['AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1032'] as const) it('serializes cell values and split strings in ' + version, () => {
    const text = 'A'.repeat(250) + '図'.repeat(128) + 'B'
    const t = { ...table, cells: [{ ...table.cells[0]!, text }, ...table.cells.slice(1)] }
    const source = createDxf({ version, tableStyles, entities: [t], blocks: [{ name: '*T1', entities: [] }] })
    for (const format of ['ascii', 'binary'] as const) {
      const d = readDxf(writeDxf(source, { format })), r = dxfRecords(d)[0]!
      const parsed = dxfLinkedTable(d, r)
      expect(parsed.style).toBe('Labels')
      expect(parsed.blockName).toBe('*T2')
      expect(parsed.cells[0]?.text).toBe(text)
      expect(parsed.cells[0]?.value?.display).toBe(version >= 'AC1021' ? text : undefined)
      expect(r.groups.some(g => g.code === 177)).toBe(version < 'AC1021')
      expect(Array.from(dxfTableOwners(parsed))).toEqual([0, 0, 2, 3, 4, 5])
      expect(dxfHandles(d).get(parsed.blockHandle!)?.type).toBe('BLOCK_RECORD')
      expect(dxfClasses(d).map(c => c.name)).toEqual(['ACAD_TABLE', 'TABLESTYLE'])
      expect(dxfTableStyle(dxfTableStyles(d).get('Labels')!).description).toBe('Schedule')
      expect(dxfBlocks(d).find(b => b.name === '*T2')!.records.filter(g => g.type === 'MTEXT')).toHaveLength(5)
    }
  })
  it('places content using margins and skips internal merged borders', () => {
    const entities = dxfTableGeometry(table, style)
    expect(entities[0]).toMatchObject({ type: 'MTEXT', position: [25, -5], height: 4, width: 46, attachment: 5 })
    expect(entities[3]).toMatchObject({ type: 'MTEXT', position: [2, -19], height: 2, width: 16 })
    expect(entities[4]).toMatchObject({ type: 'MTEXT', position: [48, -23], height: 2, width: 26 })
    expect(entities.filter(e => e.type === 'LINE')).toHaveLength(7)
    expect(entities).toContainEqual(expect.objectContaining({ type: 'LINE', start: [20, -10], end: [20, -24] }))
    expect(dxfTableGeometry(table, { ...style, flow: 1 })[0]).toMatchObject({ position: [25, 5] })
  })
  it('resolves shared border overrides and suppresses borders under multi-row merges', () => {
    const c = { ...table, cells: [{ ...empty, rowSpan: 2, colSpan: 2, text: 'Group', fill: true, fillColor: 2, borders: { top: { visible: false }, bottom: { color: 3, weight: 30 } } }, empty, empty, empty, empty, empty] }
    const output = dxfTableGeometry(c, style)
    expect(output[0]).toMatchObject({ type: 'SOLID', color: 2 })
    expect(output[1]).toMatchObject({ position: [25, -9] })
    expect(output[2]).toMatchObject({ type: 'LINE', start: [0, -18], end: [50, -18], color: 3, lineWeight: 30 })
    expect(output.filter(e => e.type === 'LINE')).toHaveLength(5)
  })
  it('fits rotated arc and inclined ellipse symbols from their projected extrema', () => {
    const mark = { name: 'Mark', entities: [{ type: 'ARC' as const, center: [0, 0] as const, radius: 2, startAngle: 0, endAngle: 180 }] }
    const cells = [...withSymbol.cells.slice(0, -1), { ...withSymbol.cells[5]!, rotation: Math.PI / 2 }]
    const drawing = createDxf({ blocks: [mark], tableStyles, entities: [{ ...withSymbol, cells }] })
    const src = dxfLinkedTable(drawing, dxfRecords(drawing)[0]!)
    expect(dxfTableGeometry(src, style, [mark])[4]).toMatchObject({ type: 'INSERT', position: [36, -21], rotation: 90, scale: [1, 1, 1] })
    const ellipse = { name: 'Mark', entities: [{ type: 'ELLIPSE' as const, center: [1, 2, 3] as const, majorAxis: [0, 4, 0] as const, ratio: 0.5, extrusion: [1, 0, 0] as const }] }
    expect(dxfTableGeometry(withSymbol, style, [ellipse])[4]).toMatchObject({ position: [34.5, -22], scale: [0.5, 0.5, 0.5] })
    const id = appendDxfEntity(drawing, src)
    expect(dxfLinkedTable(drawing, dxfHandles(drawing).get(id)!).cells[5]?.blockScale).toBe(1)
  })
  it('computes symbol placement and remaps handles on append and regeneration', () => {
    const d = createDxf({ blocks: [symbol], tableStyles, entities: [withSymbol] })
    const src = dxfLinkedTable(d, dxfRecords(d)[0]!)
    expect(src.cells[5]).toMatchObject({ blockScale: 2, blockName: 'Mark' })
    expect(dxfTableGeometry(src, style, [symbol])[4]).toMatchObject({ type: 'INSERT', position: [33, -21], scale: [2, 2, 2] })
    const id = appendDxfEntity(d, src, 'paper')
    const r = dxfHandles(d).get(id)!
    expect(dxfValue(r, 67)).toBe(1)
    expect(dxfLinkedTable(d, r)).toMatchObject({ blockName: '*T2', style: 'Labels' })
    expect(dxfClasses(d).find(c => c.name === 'ACAD_TABLE')!.instances).toBe(2)
    const rebuilt = createDxf({ blocks: [{ name: 'Other', entities: [] }, symbol], tableStyles, entities: [src] })
    const t = dxfLinkedTable(rebuilt, dxfRecords(rebuilt)[0]!)
    expect(t.cells[5]?.blockHandle).not.toBe(src.cells[5]?.blockHandle)
    expect(t.cells[5]?.blockName).toBe('Mark')
  })
  it('reconstructs a changed literal and a changed display string', () => {
    const src = createDxf({ tableStyles, entities: [table] })
    const t = dxfLinkedTable(src, dxfRecords(src)[0]!)
    const cells = t.cells.slice()
    cells[0] = { ...cells[0]!, text: 'New', value: undefined }
    cells[5] = { ...cells[5]!, value: { flags: 2, dataType: 1, unitType: 0, display: '012', format: '000', payload: [{ code: 91, value: 12 }] }, text: undefined }
    const d = createDxf({ tableStyles, entities: [{ ...t, cells }] })
    const changed = dxfTable(dxfRecords(d)[0]!)
    expect(changed.cells[5]?.value?.payload).toEqual([{ code: 91, value: 12 }])
    const text = dxfBlocks(d).find(b => b.name === changed.blockName)!.records.filter(r => r.type === 'MTEXT')
    expect(text.map(r => dxfValue(r, 1))).toEqual(['New', 'Name', 'Qty', 'Bolt', '012'])
  })
  it('reads field, attribute and override fields after proxy graphics', () => {
    const t: DxfTable = {
      ...table, blockName: '*T3', blockHandle: '22', styleHandle: '21', cells: [
        { ...empty, colSpan: 2, fieldHandle: 'AB', color: 2, fillColor: 3, fill: true, borders: { top: { weight: 40, color: 1, visible: true } } }, empty,
        { kind: 'block', blockHandle: 'FF', attributes: [{ handle: 'EA', text: 'Attribute' }] }, empty, empty, empty], overrideFields: [{ code: 40, value: 2 }]
    }
    const g = dxfTableFields(t)
    const parsed = dxfTable(record('ACAD_TABLE', [{ code: 92, value: 512 }, ...g]))
    expect(parsed.cells[0]).toMatchObject(t.cells[0]!)
    expect(parsed.cells[2]).toMatchObject(t.cells[2]!)
    expect(dxfTableFields(parsed)).toEqual(g)
    expect(() => dxfTable(record('ACAD_TABLE', g.filter(v => v.code !== 304)))).toThrow()
  })
  it('rejects invalid sizes, references, cycles and malformed styles without partial writes', () => {
    const d = createDxf({ tableStyles })
    const before = writeDxf(d)
    for (const bad of [{ ...table, style: 'other' }, withSymbol, { ...table, rowHeights: [2] }, { ...table, cells: [{ ...empty, colSpan: 3 }, ...table.cells.slice(1)] },
    { ...table, cells: [{ ...empty, merged: true }, ...table.cells.slice(1)] }, { ...table, cells: [table.cells[0]!, { ...empty, text: 'overlap' }, ...table.cells.slice(2)] }]) {
      expect(() => appendDxfEntity(d, bad)).toThrow()
      expect(writeDxf(d)).toEqual(before)
    }
    expect(() => createDxf({ version: 'AC1014', tableStyles })).toThrow()
    expect(() => createDxf({ tableStyles, blocks: [{ name: 'Mark', entities: [withSymbol] }] })).toThrow()
    expect(() => dxfTableStyleFields({ ...style, data: { ...data, borders: [] } })).toThrow()
  })
})

describe('DXF typed data columns', () => {
  const t: DxfDataTable = {
    name: 'Rows', version: 2, columns: [
      { name: 'Enabled', type: 1, code: 71, values: [true, false] },
      { name: 'Count', type: 2, code: 93, values: [-3, 4] },
      { name: 'Length', type: 3, code: 40, values: [1.25, 3] },
      { name: 'Label', type: 4, code: 3, values: ['alpha', 'beta'] },
      { name: 'XY', type: 5, code: 10, values: [[1, 2], [3, 4]] },
      { name: 'XYZ', type: 6, code: 11, values: [[1, 2, 3], [4, 5, 6]] },
      ...([331, 360, 350, 340, 330] as const).map(code => ({ name: 'Ref' + code, type: 7, code, values: ['A', 'B'] }))]
  }
  it('round-trips all supported storage codes and replaces an object in place', () => {
    const source = createDxf({ dataTables: [{ key: 'Details', table: t }] })
    for (const format of ['ascii', 'binary'] as const) {
      const doc = readDxf(writeDxf(source, { format }))
      const id = dxfDictionary(dxfRecords(doc, 'OBJECTS')[0]!).get('Details')!
      const rec = dxfHandles(doc).get(id)!
      expect(dxfDataTable(rec)).toEqual(t)
      const updated = { ...t, name: 'Updated', columns: [t.columns[0]!] }
      setDxfDataTable(doc, rec, updated)
      expect(dxfDataTable(dxfHandles(doc).get(id)!)).toEqual(updated)
    }
  })
  it('rejects truncated columns, mismatched lengths, invalid boolean data and reserved keys', () => {
    const g = dxfDataTableFields(t)
    expect(() => dxfDataTable(record('DATATABLE', g.slice(0, -1)))).toThrow()
    expect(() => dxfDataTable(record('DATATABLE', g.map(v => v.code === 71 ? { code: 71, value: 2 } : v)))).toThrow()
    expect(() => dxfDataTableFields({ ...t, columns: [...t.columns, { name: 'empty', type: 1, code: undefined, values: [] }] })).toThrow()
    expect(() => createDxf({ dataTables: [{ key: 'ACAD_LAYOUT', table: t }] })).toThrow()
  })
})
