import { describe, it, expect } from 'vitest'
import {
  appendDxfEntity, dxfTables, createDxf, dxfRecords, dxfBlocks, dxfDictionary, dxfHandles, dxfSequences,
  dxfSubclasses, dxfText, dxfValue, readDxf, writeDxf, writeDxfText,
} from '../../src/index.js'

describe('DXF independent edits', () => {
  it('preserves unedited lexical forms, mixed line endings, BOM and changes to chunk contents', () => {
    const text = '\ufeff000\nSECTION\r\n  2\rENTITIES\r\n 0\nPOINT\n 10\n+1.00E+02\n310\n01fF\n0\nENDSEC\n0\nEOF'
    const encoder = new TextEncoder()
    const input = encoder.encode(text)
    const doc = readDxf(input, { preserveFormatting: true })
    expect(writeDxf(doc)).toEqual(input)
    expect(writeDxfText(doc)).toContain(' 10\r\n100\r\n')
    const point = dxfRecords(doc)[0]!
    const bytes = dxfValue(point, 310) as Uint8Array
    bytes[1] = 254
    input.fill(0)
    expect(writeDxf(doc)).toEqual(encoder.encode(text.replace('01fF', '01FE')))
    point.groups[1]!.value = -0
    expect(Object.is(dxfValue(dxfRecords(readDxf(writeDxf(doc)))[0]!, 10), -0)).toBe(true)
  })

  it('distinguishes a Shift JIS trail byte from a control escape', () => {
    const text = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1018\n9\n$DWGCODEPAGE\n3\nANSI_932\n0\nENDSEC\n' +
      '0\nSECTION\n2\nENTITIES\n0\nTEXT\n1\n\x83\x5eJ^J\x83\x5e\n0\nENDSEC\n0\nEOF\n'
    const bytes = Uint8Array.from(text, c => c.charCodeAt(0))
    const doc = readDxf(bytes, { preserveFormatting: true })
    expect(dxfText(dxfRecords(doc)[0]!)).toBe('タJ\nタ')
    expect(writeDxf(doc)).toEqual(bytes)
    expect(readDxf(writeDxf(doc, { format: 'binary' })).groups).toEqual(doc.groups)
  })

  it('uses a signed int32 for binary data and preserves all color bits', () => {
    const doc = readDxf('0\nSECTION\n2\nOBJECTS\n0\nSOLID_BACKGROUND\n100\nAcDbSolidBackground\n90\n-1039547853\n0\nENDSEC\n0\nEOF\n')
    const bytes = writeDxf(doc, { format: 'binary' })
    expect(readDxf(bytes).groups).toEqual(doc.groups)
    doc.groups[4]!.value = 3255419443
    expect(writeDxf(doc, { format: 'binary' })).toEqual(bytes)
  })

  it('registers a new layer and application when appending to a drawing', () => {
    const doc = createDxf()
    appendDxfEntity(doc, {
      type: 'POINT', layer: 'Added', point: [1, 1],
      extra: [{ code: 1001, value: 'CUSTOM' }, { code: 1000, value: 'data' }],
    })
    const copy = readDxf(writeDxf(doc))
    const tables = dxfTables(copy)
    for (const [name, entry] of [['APPID', 'CUSTOM'], ['LAYER', 'Added']]) {
      const table = tables.find(t => t.name === name)!
      expect(table.records.map(r => dxfValue(r, 2))).toContain(entry)
      expect(dxfValue(table.header, 70)).toBe(table.records.length)
    }
    expect(dxfHandles(copy).get(String(dxfValue(dxfRecords(copy)[0]!, 5)))!.type).toBe('POINT')
  })

  it('links attribute definitions, block references and the layout dictionary', () => {
    const doc = createDxf({
      blocks: [{
        name: 'Detail', entities: [
          { type: 'ATTDEF', tag: 'ID', text: '', height: 1, position: [1, 2], prompt: 'Identifier' },
        ]
      }],
      entities: [{
        type: 'INSERT', name: 'Detail', position: [10, 20], attributes: [
          { tag: 'ID', text: '日本語', height: 1, position: [11, 22], locked: true },
        ]
      }],
    })
    const copy = readDxf(writeDxf(doc, { format: 'binary' }))
    const block = dxfBlocks(copy).find(b => b.name === 'Detail')!
    expect(dxfValue(block.header, 70)).toBe(2)
    const [seq] = dxfSequences(dxfRecords(copy))
    expect(seq!.end!.type).toBe('SEQEND')
    expect(dxfValue(seq!.children[0]!, 330)).toBe(dxfValue(seq!.header, 5))
    expect(dxfText(seq!.children[0]!)).toBe('日本語')
    expect(dxfSubclasses(seq!.children[0]!).map(x => x.name)).toEqual(['AcDbEntity', 'AcDbText', 'AcDbAttribute'])
    expect(() => dxfSequences([seq!.header])).toThrow(/SEQEND/)
    const objects = dxfRecords(copy, 'OBJECTS')
    const layout = dxfDictionary(objects[0]!).get('ACAD_LAYOUT')!
    const handles = dxfHandles(copy)
    const model = dxfDictionary(handles.get(layout)!).get('Model')!
    expect(handles.get(model)!.type).toBe('LAYOUT')
  })
})
