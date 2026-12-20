import { describe, it, expect } from 'vitest'
import {
  createDxf, writeDxf, readDxf, dxfRecords, dxfBlocks, dxfTables, dxfValue, dxfHandles, dxfHeader, appendDxfEntity,
  dxfLayer, dxfLayerFields, dxfLayerTransparency, dxfAppId, dxfLineType, dxfLineTypeFields, dxfLineTypeLength, dxfLinkedLineType,
  dxfBlockBoundary, dxfBlockBoundaryGroups, dxfBlockRecord, dxfBlockRecordFields, dxfBlockReferences, dxfBlockUnitData,
  setDxfSymbols, setDxfBlockProperties, type DxfDocument, type DxfTextStyle, type DxfLineType, type DxfLayer, type DxfRecord
} from '../../src/index.js'

const label: DxfTextStyle = { name: 'Label', font: 'label.shx', flags: 0, fixedHeight: 0, lastHeight: 1, widthFactor: 1, oblique: 0, generation: 0 }
const shape = { ...label, name: '', font: 'shape.shx', flags: 1 }
const dashed: DxfLineType = { name: 'Guide', description: 'Dot dash', elements: [{ length: 3 }, { length: -2 }, { length: 0 }, { length: -1 }] }
const complex: DxfLineType = {
  name: 'Mixed', elements: [
    { length: 2 }, { length: -1, flags: 3, style: 'label', text: 'A', rotation: 1, offsetX: 0.5, offsetY: 1, scale: 2 },
    { length: -1, flags: 4, style: 'shape.shx', shape: 133, rotation: 0.5 }
  ]
}
const xdata = [{ application: 'AcCmTransparency', groups: [{ code: 1071, value: 0x02000080 }] }]
const layer: DxfLayer = {
  name: 'Guides', color: -4, flags: 5, trueColor: 0x123456, lineType: 'Mixed', plot: false,
  lineWeight: 30, plotStyle: '0', material: '0', visualStyle: '0', xdata
}
const preview = Uint8Array.from({ length: 270 }, (_, i) => i % 256)
const row = (d: DxfDocument, type: string, name: string) => dxfRecords(d, 'TABLES').find(r => r.type === type && dxfValue(r, 2) === name)!
const record = (type: string, groups: DxfRecord['groups']): DxfRecord => ({ type, groups: [{ code: 0, value: type }, ...groups], start: 0, end: groups.length + 1 })

describe('DXF symbols and block metadata', () => {
  for (const version of ['AC1006', 'AC1009', 'AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
    it('preserves simple patterns, boundaries, units and visibility in ' + version, () => {
      const doc = createDxf({
        version, lineTypes: [dashed], applications: version >= 'AC1009' ? [{ name: 'MYAPP', flags: 64 }] : [],
        layers: [{ name: 'Off', lineType: 'Guide', flags: 5, color: -7 }],
        blocks: [{
          name: 'Part', base: [1, 2], description: 'Marker', beginStyle: { layer: 'Start', lineTypeScale: 2 }, endStyle: { layer: 'End' },
          record: version >= 'AC1012' ? { units: 4, preview } : undefined, entities: []
        }],
        entities: [{ type: 'POLYLINE', vertices: [[0, 0], [1, 2]], sequenceEnd: { color: 2, layer: 'End' } }]
      })
      for (const format of ['ascii', 'binary'] as const) {
        const copy = readDxf(writeDxf(doc, { format }))
        const l = dxfLineType(row(copy, 'LTYPE', 'Guide'))
        expect(l.length).toBe(6)
        expect(l.elements.map(e => e.length)).toEqual([3, -2, 0, -1])
        expect(dxfLayer(row(copy, 'LAYER', 'Off'))).toMatchObject({ flags: 5, color: -7, lineType: 'Guide' })
        if (version >= 'AC1009') expect(dxfAppId(row(copy, 'APPID', 'MYAPP'))).toEqual({ name: 'MYAPP', flags: 64 })
        const b = dxfBlocks(copy).find(b => b.name === 'Part')!
        expect(dxfBlockBoundary(b.header)).toMatchObject({ base: [1, 2, 0], description: 'Marker', layer: 'Start', lineTypeScale: 2 })
        expect(dxfBlockBoundary(b.end)).toMatchObject({ type: 'ENDBLK', layer: 'End' })
        expect(dxfBlockBoundary(dxfRecords(copy).find(r => r.type === 'SEQEND')!)).toMatchObject({ color: 2, layer: 'End' })
        if (version >= 'AC1012') {
          const r = row(copy, 'BLOCK_RECORD', 'Part')
          const info = dxfBlockRecord(r)
          expect(info.preview).toEqual(preview)
          expect(r.groups.filter(g => g.code === 310).map(g => (g.value as Uint8Array).length)).toEqual([127, 127, 16])
          expect(info.units ?? dxfBlockUnitData(info)?.units).toBe(4)
          expect(dxfBlockBoundary(b.header).owner).toBe(dxfValue(r, 5))
          setDxfBlockProperties(copy, r, { preview: null, units: 6 })
          const updated = dxfBlockRecord(row(copy, 'BLOCK_RECORD', 'Part'))
          expect(updated.preview).toBeUndefined()
          expect(updated.units ?? dxfBlockUnitData(updated)?.units).toBe(6)
          expect(() => setDxfBlockProperties(copy, r, { preview })).toThrow(/Stale/)
        }
      }
    })
  }
  it('rebinds complex patterns across documents by text name or shape file', () => {
    const doc = createDxf({ textStyles: [shape, label], lineTypes: [complex], layers: [layer] })
    const source = dxfLinkedLineType(row(doc, 'LTYPE', 'Mixed'), dxfRecords(doc, 'TABLES'))
    expect(source.elements[1]).toMatchObject({ flags: 3, rotation: 1, text: 'A', shape: 0, style: 'Label' })
    expect(source.elements[2]).toMatchObject({ flags: 4, rotation: 0.5, shape: 133, style: 'shape.shx' })
    expect(dxfLayer(row(doc, 'LAYER', 'Guides'))).toEqual(layer)
    expect(dxfLayerTransparency(layer)).toBe(0x02000080)
    const target = createDxf()
    setDxfSymbols(target, { layers: [layer], textStyles: [label, shape], lineTypes: [source] })
    const index = dxfHandles(target)
    const copy = dxfLineType(row(target, 'LTYPE', 'Mixed'))
    expect(dxfValue(index.get(copy.elements[1]!.styleHandle!)!, 2)).toBe('Label')
    expect(dxfValue(index.get(copy.elements[2]!.styleHandle!)!, 3)).toBe('shape.shx')
    expect(row(target, 'APPID', 'AcCmTransparency')).toBeDefined()
    for (const t of dxfTables(target)) expect(dxfValue(t.header, 70)).toBe(t.records.length)
  })
  it('preserves handles, comments, unrelated control groups and XDATA on replacement', () => {
    const doc = createDxf({ layers: [layer], textStyles: [label, shape], lineTypes: [complex] })
    const src = row(doc, 'LAYER', 'Guides')
    const id = dxfValue(src, 5)
    doc.groups.splice(src.start + 2, 0, { code: 102, value: '{X' }, { code: 62, value: 66 }, { code: 102, value: '}' }, { code: 999, value: 'Keep' })
    const before = dxfHeader(doc, '$HANDSEED')[0]!.value
    setDxfSymbols(doc, { layers: [{ name: 'Guides', color: 6, flags: 2 }] })
    const updated = row(doc, 'LAYER', 'Guides')
    expect(dxfLayer(updated)).toMatchObject({ name: 'Guides', color: 6, flags: 2, xdata })
    expect(dxfValue(updated, 62)).toBe(66)
    expect(dxfValue(updated, 999)).toBe('Keep')
    expect(dxfValue(updated, 5)).toBe(id)
    expect(dxfHeader(doc, '$HANDSEED')[0]!.value).toBe(before)
  })
  it('rejects conflicting batches and missing references without partial edits', () => {
    const doc = createDxf()
    const before = writeDxf(doc)
    expect(() => setDxfSymbols(doc, { lineTypes: [dashed], layers: [layer] })).toThrow(/line type/)
    expect(() => setDxfSymbols(doc, { textStyles: [label], lineTypes: [complex] })).toThrow(/style/)
    expect(() => setDxfSymbols(doc, { layers: [{ name: 'A' }, { name: 'a' }] })).toThrow(/Duplicate/)
    expect(() => createDxf({ version: 'AC1009', lineTypes: [complex], textStyles: [label, shape] })).toThrow()
    expect(() => createDxf({ version: 'AC1015', layers: [layer] })).toThrow()
    expect(() => createDxf({ applications: [{ name: 'A' }, { name: 'a' }] })).toThrow()
    expect(writeDxf(doc)).toEqual(before)
  })
  it('separates malformed source values from new registrations', () => {
    const l = { ...dashed, length: 4 }
    const r = record('LTYPE', dxfLineTypeFields(l))
    expect(dxfLineType(r).length).toBe(4)
    expect(dxfLineTypeLength(dxfLineType(r))).toBe(6)
    expect(() => dxfLineType({ ...r, groups: r.groups.slice(0, -1) })).toThrow(/count/)
    expect(dxfLayer(record('LAYER', dxfLayerFields({ name: 'X', color: 0 }))).color).toBe(0)
    expect(() => createDxf({ layers: [{ name: 'X', color: 0 }] })).toThrow()
    expect(() => dxfLineTypeFields({ ...dashed, elements: [{ length: 1, text: 'T' }] })).toThrow(/handle/)
    expect(() => dxfLineTypeFields({ ...dashed, elements: [{ length: 1, flags: 6, shape: 1, styleHandle: '1' }] })).toThrow()
  })
  it('keeps null slots, mismatches, missing handles, unknown types and empty previews distinct', () => {
    const b = record('BLOCK_RECORD', dxfBlockRecordFields({ name: 'A', preview: new Uint8Array(), references: ['0', '01', '2', '3', '4'] }))
    const index = new Map([['1', record('INSERT', [{ code: 2, value: 'a' }])], ['2', record('INSERT', [{ code: 2, value: 'B' }])], ['3', record('CUSTOM', [])]])
    expect(dxfBlockReferences(b, index).map(x => x.status)).toEqual(['null', 'matched', 'mismatch', 'other', 'missing'])
    expect(dxfBlockRecord(b).preview).toEqual(new Uint8Array())
    expect(() => dxfBlockRecord({ ...b, groups: b.groups.slice(0, -1) })).toThrow(/Unclosed/)
    expect(() => dxfBlockBoundaryGroups({ type: 'SEQEND', name: 'X' })).toThrow()
  })
  it('keeps xref paths and manages both block flags and metadata', () => {
    const d = createDxf({ blocks: [{ name: 'Ref', flags: 4, path: 'sub/ref.dxf', entities: [], record: { explodable: false, uniformScale: true } }] })
    expect(dxfBlockBoundary(dxfBlocks(d).find(b => b.name === 'Ref')!.header)).toMatchObject({ path: 'sub/ref.dxf', flags: 4 })
    const r = row(d, 'BLOCK_RECORD', 'Ref')
    expect(dxfBlockRecord(r)).toMatchObject({ explodable: false, uniformScale: true })
    setDxfBlockProperties(d, r, { explodable: true, uniformScale: false, preview })
    expect(dxfBlockRecord(row(d, 'BLOCK_RECORD', 'Ref'))).toMatchObject({ explodable: true, uniformScale: false, preview })
    appendDxfEntity(d, { type: 'INSERT', name: 'Ref', position: [0, 0], attributes: [{ tag: 'N', text: 'A', height: 1, position: [0, 0] }], sequenceEnd: { layer: 'End' } })
    expect(row(d, 'LAYER', 'End')).toBeDefined()
    expect(() => createDxf({ blocks: [{ name: 'Ref', path: 'invalid.dxf', entities: [] }] })).toThrow(/path/)
  })
})
