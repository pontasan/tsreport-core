import { describe, it, expect } from 'vitest'
import {
  createDxf, dxfRecords, dxfBlocks, dxfSequences, dxfValue, dxfText, dxfTextEntity, dxfTextEntityFields, dxfTextAnchors, setDxfTextEntities,
  dxfAttributeBindings, dxfMTextXData, dxfMTextXDataFields, dxfMTextColumnRecords, dxfHandles, dxfTextStyle, dxfTextStyleFields,
  dxfProxyGraphics, setDxfProxyGraphics, readDxf, writeDxf, appendDxfEntity,
  type DxfMText, type DxfTextStyle, type DxfMTextXData, type DxfRecord, type DxfAttribute, type DxfTextEntity
} from '../../src/index.js'

const text = {
  type: 'TEXT', position: [1, 2, 3], text: 'A', height: 3, alignment: [5, 6, 7], horizontal: 1, vertical: 2,
  rotation: 23, widthFactor: 0.9, oblique: -15, style: 'Label', generation: 6, thickness: -1, extrusion: [0, 0, -1]
} as const
const def = { type: 'ATTDEF', position: [0, 0, 0], prompt: 'Code', tag: 'ID', text: '', height: 1, fieldLength: 6, flags: 9 } as const
const attr: DxfAttribute = { tag: 'id', text: 'Instance', height: 1, position: [2, 3, 4], extrusion: [0, 1, 0], flags: 4 }
const style: DxfTextStyle = { name: 'Label', flags: 0, fixedHeight: 0, widthFactor: 1.25, oblique: 9, generation: 2, lastHeight: 7, font: 'regular.shx', bigFont: 'extra.shx' }
const multi: DxfMText = {
  type: 'MTEXT', text: '{\\H1.5x;文字}\\P' + ('Label 😀'.repeat(68)), position: [7, 2, 3], height: 2, width: 80, attachment: 8,
  flow: 3, extrusion: [0, 1, 0], direction: [1, 0, 0], style: 'Label', lineSpacing: 2, spacingFactor: 1.4
}
const columns = { kind: 2, count: 3, width: 24, gutter: 4, reversed: true, autoHeight: false, heights: [30, 21, 0] }
const embedded = { ...columns, flags: 1, direction: [1, 0, 0] as const, position: multi.position, referenceWidth: 80, definedHeight: 0, totalWidth: 80, totalHeight: 30 }
const first = (e: DxfMText) => dxfRecords(createDxf({ entities: [e] }))[0]!

describe('DXF text, styles and block attributes', () => {
  for (const version of ['AC1006', 'AC1009', 'AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
    it('reconstructs style, text and attribute fields in ' + version, () => {
      const a = version >= 'AC1021' ? { ...attr, locked: true } : attr
      const doc = createDxf({
        version, textStyles: [style], blocks: [{ name: 'A', entities: [def] }],
        entities: [text, { type: 'INSERT', name: 'A', position: [0, 0], extrusion: [1, 0, 0], attributes: [a] }]
      })
      if (version >= 'AC1012') appendDxfEntity(doc, multi)
      for (const format of ['ascii', 'binary'] as const) {
        const saved = readDxf(writeDxf(doc, { format }))
        const r = dxfRecords(saved)
        const s = dxfRecords(saved, 'TABLES').find(r => r.type === 'STYLE' && dxfValue(r, 2) === 'Label')!
        expect(dxfTextStyle(s)).toEqual(style)
        expect(dxfTextStyleFields(style)).toEqual(s.groups.slice(-9))
        expect(dxfTextEntity(r[0]!)).toEqual(text)
        expect(dxfTextAnchors(text)).toEqual([[-5, 6, -7]])
        expect(dxfTextEntity(r[2]!)).toEqual({ type: 'ATTRIB', ...a, attributeVersion: version >= 'AC1024' ? 0 : undefined })
        expect(dxfTextAnchors(dxfTextEntity(r[2]!))).toEqual([[-2, 4, 3]])
        const [binding] = dxfAttributeBindings(dxfBlocks(saved).find(b => b.name === 'A')!, dxfSequences(r)[1]!)
        expect(binding?.status).toBe('assigned')
        expect(dxfTextEntity(binding!.definition!)).toMatchObject(def)
        if (version >= 'AC1012') {
          const v = r[r.length - 1]!
          expect(dxfTextEntity(v)).toMatchObject(multi)
          expect(dxfText(v)).toBe(multi.text)
          expect(dxfTextAnchors(dxfTextEntity(v))).toEqual([[7, 2, 3]])
          expect(dxfTextEntityFields(dxfTextEntity(v), version).map(g => g.value)).toEqual(v.groups.slice(5).map(g => g.value))
        }
      }
    })
  }
  it('honors fitted and aligned endpoints and ordinary baseline anchors', () => {
    for (const horizontal of [0, 1, 2, 3, 4, 5]) {
      const anchors = dxfTextAnchors({ ...text, horizontal, vertical: 0 })
      expect(anchors).toEqual(horizontal === 0 ? [[-1, 2, -3]] : horizontal === 3 || horizontal === 5 ? [[-1, 2, -3], [-5, 6, -7]] : [[-5, 6, -7]])
    }
    expect(() => createDxf({ entities: [{ ...text, alignment: undefined }] })).toThrow(/alignment/)
    expect(() => createDxf({ entities: [{ ...text, horizontal: 3 }] })).toThrow(/justification/)
  })
  it('separates an attribute extension, embedded text, two position flags and a second alignment', () => {
    const extension = { cloning: 1, multiline: 2, locked: true, secondary: ['B', 'C'], alignment: [4, 5, 6] as const, scale: 1, tag: 'ID' }
    const entity = {
      ...def, attributeVersion: 0, locked: false, alignment: [4, 5, 6] as const, horizontal: 2,
      secondaryAlignment: { generation: 1, horizontal: 0, alignment: [1, 1, 0] as const }, extension, multiline: multi
    }
    const doc = createDxf({ entities: [entity] })
    for (const format of ['ascii', 'binary'] as const) {
      const r = dxfRecords(readDxf(writeDxf(doc, { format })))[0]!
      expect(r.groups.filter(g => g.code === 280).map(g => g.value)).toEqual([0, 0, 1])
      expect(dxfTextEntity(r)).toMatchObject(entity)
      expect(dxfText(r)).toBe('')
      expect(() => dxfTextEntity({ ...r, groups: r.groups.filter(g => g.code !== 340) })).toThrow(/count/)
    }
    expect(() => createDxf({ version: 'AC1027', entities: [entity] })).toThrow(/AC1032/)
  })
  it('matches duplicate tags in order and reports missing, constant and unmatched definitions', () => {
    const doc = createDxf({
      blocks: [{ name: 'A', entities: [def, def, { ...def, tag: 'C', flags: 2 }, { ...def, tag: 'M' }] }], entities: [
        { type: 'INSERT', position: [0, 0], name: 'A', attributes: [attr, { ...attr, text: 'second' }, { ...attr, tag: 'unmatched' }] }]
    })
    const bindings = dxfAttributeBindings(dxfBlocks(doc).find(b => b.name === 'A')!, dxfSequences(dxfRecords(doc))[0]!)
    expect(bindings.map(b => b.status)).toEqual(['assigned', 'assigned', 'constant', 'missing', 'unmatched'])
    expect(dxfText(bindings[1]!.attribute!)).toBe('second')
  })
  it('distinguishes direction precedence, background colors and embedded measurements', () => {
    const background = { flags: 17, index: 3, colors: [{ code: 421, value: 0x112233 }, { code: 431, value: 'custom' }], scale: 1.1, transparency: 7 }
    for (const rotationLast of [true, undefined]) {
      const e = { ...multi, rotation: 27, rotationLast, definedHeight: 0, background, embedded }
      const r = first(e)
      expect(dxfTextEntity(r)).toMatchObject(e)
      expect(r.groups.filter(g => g.code === 46).map(g => g.value)).toEqual([0, 30, 21, 0])
      expect(dxfTextEntityFields(dxfTextEntity(r))).toEqual(r.groups.slice(5))
    }
    expect(() => first({ ...multi, embedded: { ...embedded, referenceWidth: 12 } })).toThrow(/Inconsistent/)
    expect(() => first({ ...multi, embedded: { ...embedded, heights: [1] } })).toThrow(/count/)
  })
  it('distinguishes group 50 angle from direct column heights', () => {
    const r = first({ ...multi, rotation: 15, columns })
    expect(r.groups.filter(g => g.code === 50).map(g => g.value)).toEqual([15, 3, 30, 21, 0])
    expect(dxfTextEntity(r)).toMatchObject({ rotation: 15, columns })
    expect(() => dxfTextEntity({ ...r, groups: r.groups.slice(0, -1) })).toThrow(/count/)
  })
  it('uses separate historical column counts and resolves linked handles', () => {
    const doc = createDxf({ version: 'AC1021', entities: [multi, multi] })
    const links = dxfRecords(doc).map(r => String(dxfValue(r, 5)))
    const x: DxfMTextXData = { columns, links, definedHeight: 13, borders: { flags: 16, scale: 1.2, handles: ['A'] }, spacing: { style: 1, factor: 1, flags: 0 } }
    const id = appendDxfEntity(doc, { ...multi, extra: dxfMTextXDataFields(x) })
    const index = dxfHandles(doc), r = index.get(id)!
    expect(dxfMTextXData(r)).toEqual(x)
    expect(dxfMTextColumnRecords(r, index).map(c => dxfValue(c, 5))).toEqual([id, ...links])
    expect(() => dxfMTextColumnRecords(r, new Map())).toThrow(/linked/)
    expect(() => dxfMTextXData({ ...r, groups: r.groups.slice(0, -1) })).toThrow(/Unclosed/)
  })
  it('keeps style metadata, shape rows and the standard style distinct', () => {
    const updated = { ...style, name: 'Standard', typeface: { family: 'Example', flags: 34 } }
    const shape = { ...style, name: '', flags: 1 }
    const doc = createDxf({ textStyles: [style, updated, shape] })
    const styles = dxfRecords(doc, 'TABLES').filter(r => r.type === 'STYLE').map(dxfTextStyle)
    expect(styles).toEqual([updated, style, shape])
    expect(() => createDxf({ textStyles: [style, style] })).toThrow(/Duplicate/)
    expect(() => createDxf({ textStyles: [{ ...style, name: '' }] })).toThrow(/Missing/)
  })
  it('edits atomically while retaining XDATA and application groups', () => {
    const doc = createDxf({ entities: [{ ...text, extra: [{ code: 102, value: '{D' }, { code: 1, value: 'NOT CONTENT' }, { code: 102, value: '}' }, { code: 1001, value: 'X' }, { code: 1000, value: '!' }] }, multi] })
    setDxfProxyGraphics(doc, dxfRecords(doc)[0]!, { sizeCode: 160, commands: [{ type: 7, data: new Uint8Array(4) }] })
    const [r, s] = dxfRecords(doc) as [DxfRecord, DxfRecord]
    const edit = { record: r, entity: { ...text, text: 'New' } }
    const unchanged = writeDxf(doc)
    const bad: DxfTextEntity = { ...multi, spacingFactor: 5 }
    expect(() => setDxfTextEntities(doc, [edit, { record: s, entity: bad }])).toThrow()
    expect(() => setDxfTextEntities(doc, [edit, edit])).toThrow()
    expect(writeDxf(doc)).toEqual(unchanged)
    setDxfTextEntities(doc, [{ record: s, entity: { ...multi, text: 'Replaced' } }, edit])
    const next = dxfRecords(doc)
    expect(next.map(dxfText)).toEqual(['New', 'Replaced'])
    expect(dxfValue(next[0]!, 1000)).toBe('!')
    expect(dxfValue(next[0]!, 1, 1)).toBe('NOT CONTENT')
    expect(dxfProxyGraphics(next[0]!)).toBeUndefined()
    expect(() => setDxfTextEntities(doc, [edit])).toThrow(/stale/)
  })
})
