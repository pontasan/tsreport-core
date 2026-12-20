import { describe, it, expect } from 'vitest'
import {
  createDxf, writeDxf, readDxf, dxfRecords, dxfField, dxfFieldFields, dxfFieldList, dxfFieldListFields, dxfText,
  dxfFieldIndex, rebuildDxfFieldList, dxfFieldText, dxfFieldTree, dxfFieldTextChecksum, appendDxfTextField, dxfHandles, dxfClasses, dxfValue,
  setDxfField, setDxfFieldResult, dxfDataTable, setDxfDataTable,
  type DxfField, type DxfFieldTree, type DxfFieldValue, type DxfGroup, type DxfRecord
} from '../../src/index.js'

const format = { flags: 0, unitType: 0, format: '', display: '' }
function literal(text: string): DxfFieldTree {
  return {
    evaluator: 'AcVar', expression: '\\AcVar Filename', children: [], objects: [], evaluationOptions: 63, filingOptions: 0, state: 59, status: 2, errorCode: 0, errorMessage: '',
    data: [{ key: 'Variable', value: { dataType: 4, code: 1, value: 'Filename', extended: format } }],
    cache: { dataType: 4, code: 1, value: text, extended: format }, formatted: text
  }
}
function textField(expression: string, children: DxfFieldTree[], text: string): DxfFieldTree {
  return {
    ...literal(text), evaluator: '_text', expression, children, state: 41,
    data: [{ key: 'ACFD_FIELDTEXT_CHECKSUM', value: { code: 140, dataType: 2, value: dxfFieldTextChecksum(text), extended: format } }]
  }
}
const tree = textField('File %<\\_FldIdx 0>%', [literal('A')], 'File A')
function field(): DxfField { return { ...literal('A'), children: [] } }
function record(groups: DxfGroup[], type = 'FIELD'): DxfRecord {
  return { start: 0, end: groups.length, type, groups }
}
function doc() {
  return createDxf({ entities: [{ type: 'MTEXT', text: 'File A', height: 1, width: 10, position: [0, 0] }, { type: 'TEXT', text: 'File A', height: 1, position: [10, 2] }] })
}
describe('DXF field objects', () => {
  it('keeps typed values, extended displays, object pointers and repeated keys distinct', () => {
    const text = 'a'.repeat(249) + '🌐' + '文'.repeat(300)
    const values: DxfFieldValue[] = [{ code: undefined, dataType: 0 }, { code: 91, dataType: 1, value: -2 }, { code: 140, dataType: 2, value: 1.5 },
    { code: 330, dataType: 32, value: 'B' }, { code: 10, dataType: 16, value: [1, 2] }, { code: 11, dataType: 32, value: [1, 2, 3] },
    { code: 1, dataType: 4, value: text, extended: { ...format, display: text } }, { code: 92, dataType: 8, value: new Uint8Array(280).fill(7) }]
    const f = { ...field(), expression: text, formatted: text, format: 'unit', objects: ['F'], children: ['10', '11'], data: values.map(value => ({ key: 'same', value })) }
    const g = dxfFieldFields(f)
    expect(g.filter(v => v.code === 310).map(v => (v.value as Uint8Array).length)).toEqual([127, 127, 26])
    expect(g.filter(v => v.code === 3 || v.code === 9).map(v => String(v.value).length)).toEqual([249, 250, 249, 250])
    expect(dxfField(record([{ code: 330, value: '3' }, ...g], 'ACAD_FIELD'))).toEqual(f)
  })
  it('rejects invalid value framing, declared lengths and ownership', () => {
    const g = dxfFieldFields({ ...field(), cache: { dataType: 8, code: 92, value: new Uint8Array(5), extended: format } })
    for (const code of [304, 310, 7, 98]) {
      expect(() => dxfField(record(g.filter(v => v.code !== code)))).toThrow()
    }
    expect(() => dxfField(record(g.map(v => v.code === 98 ? { code: 98, value: 100 } : v)))).toThrow()
    expect(() => dxfFieldFields({ ...field(), children: ['0'] })).toThrow()
    expect(() => dxfFieldFields({ ...field(), objects: ['Z'] })).toThrow()
  })
  it('separates declared list size from actual references and ignores reactors', () => {
    const list = { declaredCount: 3, handles: ['B', 'C'] }
    const groups = [{ code: 330, value: 'A' }, ...dxfFieldListFields(list)]
    expect(dxfFieldList(record(groups, 'FIELDLIST'))).toEqual(list)
  })
  it('resolves expressions without treating inserted text as replacement syntax', () => {
    expect(dxfFieldText(tree)).toEqual('File A')
    expect(dxfFieldText(tree, () => '$&')).toEqual('File $&')
    expect(dxfFieldTextChecksum('ABC')).toEqual(398)
    expect(() => dxfFieldText({ ...tree, expression: '%<\\_FldIdx 3>%' })).toThrow()
    const cyclic = { ...tree }
    cyclic.children = [cyclic]
    expect(() => dxfFieldText(cyclic)).toThrow()
  })
  for (const encoding of ['ascii', 'binary'] as const) it('registers more than one tree and edits it in ' + encoding, () => {
    const drawing = doc()
    const one = appendDxfTextField(drawing, dxfRecords(drawing)[0]!, tree)
    const two = appendDxfTextField(drawing, dxfRecords(drawing)[1]!, tree)
    const copy = readDxf(writeDxf(drawing, { format: encoding }))
    const index = dxfFieldIndex(copy)
    expect(index.issues).toEqual([])
    expect(index.fields.size).toBe(4)
    expect(index.bindings.map(v => v.handle)).toEqual([one, two])
    expect(dxfClasses(copy).map(v => [v.name, v.instances])).toEqual([['FIELD', 4], ['FIELDLIST', 1]])
    const child = index.fields.get(one)!.children[0]!
    const updated = 'é'.repeat(800)
    const rec = dxfHandles(copy).get(child)!
    setDxfFieldResult(copy, rec, { cache: { dataType: 4, code: 1, value: updated, extended: format }, formatted: updated, status: 2, errorCode: 0, errorMessage: '' })
    const parsed = readDxf(writeDxf(copy, { format: encoding }))
    const next = dxfFieldIndex(parsed)
    const expected = 'File ' + updated
    expect(dxfRecords(parsed).map(dxfText)).toEqual([expected, 'File A'])
    expect(dxfFieldText(dxfFieldTree(next, one))).toBe(expected)
    expect(next.fields.get(one)!.formatted).toBe(expected)
    expect(next.fields.get(one)!.data[0]!.value).toMatchObject({ value: dxfFieldTextChecksum(expected) })
    expect(next.fields.get(two)!.formatted).toBe('File A')
    expect(next.issues).toEqual([])
  })
  it('refreshes ancestors of a nested leaf and keeps siblings unchanged', () => {
    const nested = textField('%<\\_FldIdx 0>% %<\\_FldIdx 1>%', [literal('File'), textField('%<\\_FldIdx 0>%', [literal('A')], 'A')], 'File A')
    const d = doc(), id = appendDxfTextField(d, dxfRecords(d)[0]!, nested)
    const index = dxfFieldIndex(d)
    const inner = index.fields.get(id)!.children[1]!, leaf = index.fields.get(inner)!.children[0]!
    setDxfFieldResult(d, dxfHandles(d).get(leaf)!, { cache: { code: 91, dataType: 1, value: 42, extended: format }, formatted: '42', status: 2, errorCode: 0, errorMessage: '' })
    expect(dxfText(dxfRecords(d)[0]!)).toBe('File 42')
    expect(dxfFieldIndex(d).fields.get(inner)!.formatted).toBe('42')
  })
  it('preserves the owner graph on a metadata edit and rejects stale records', () => {
    const d = doc(), id = appendDxfTextField(d, dxfRecords(d)[0]!, tree)
    const r = dxfHandles(d).get(id)!, f = dxfField(r)
    expect(() => setDxfField(d, r, { ...f, children: [] })).toThrow()
    setDxfField(d, r, { ...f, evaluationOptions: 32 })
    expect(dxfFieldIndex(d).fields.get(id)?.evaluationOptions).toBe(32)
    expect(() => setDxfField(d, r, f)).toThrow()
  })
  it('rebuilds a registry explicitly without changing owner pointers', () => {
    const d = doc(), id = appendDxfTextField(d, dxfRecords(d)[0]!, tree)
    const list = dxfRecords(d, 'OBJECTS').find(r => r.type === 'FIELDLIST')!
    list.groups.find(g => g.code === 90)!.value = 32
    list.groups.slice().reverse().find(g => g.code === 330)!.value = 'FFFF'
    expect(dxfFieldIndex(d).issues.map(i => i.kind)).toEqual(['count', 'missing', 'unlisted'])
    rebuildDxfFieldList(d)
    const index = dxfFieldIndex(d)
    expect(index.issues).toEqual([])
    expect([...index.lists.values()][0]!.handles).toEqual([id, ...index.fields.get(id)!.children])
  })
  it('reports cycles, lost list references and dangling object links', () => {
    const d = doc(), id = appendDxfTextField(d, dxfRecords(d)[0]!, tree)
    const list = dxfRecords(d, 'OBJECTS').find(r => r.type === 'FIELDLIST')!
    list.groups.find(g => g.code === 90)!.value = 0
    const r = dxfHandles(d).get(id)!
    r.groups.find(g => g.code === 360)!.value = id
    setDxfField(d, r, { ...dxfField(r), objects: ['ABC'] })
    const index = dxfFieldIndex(d)
    expect(index.issues.map(x => x.kind)).toEqual(expect.arrayContaining(['count', 'cycle', 'object', 'owner']))
    expect(() => dxfFieldTree(index, id)).toThrow()
  })
  it('rejects duplicate bindings and mismatches without allocating partial dictionaries', () => {
    const d = doc()
    const r = dxfRecords(d)[0]!
    const original = writeDxf(d)
    expect(() => appendDxfTextField(d, r, literal('B'))).toThrow()
    expect(() => appendDxfTextField(d, r, { ...tree, objects: ['ABC'] })).toThrow()
    expect(writeDxf(d)).toEqual(original)
    appendDxfTextField(d, r, tree)
    const before = writeDxf(d)
    expect(() => appendDxfTextField(d, r, tree)).toThrow()
    expect(() => appendDxfTextField(d, dxfRecords(d)[0]!, tree)).toThrow()
    expect(writeDxf(d)).toEqual(before)
  })
  it('keeps the legacy data table subclass on replacement', () => {
    const d = createDxf({ version: 'AC1015', dataTables: [{ key: 'Details', table: { recordType: 'ACDBDATATABLE', name: 'A', version: 2, columns: [{ type: 1, name: 'n', code: 93, values: [1, 2] }] } }] })
    const r = dxfRecords(d, 'OBJECTS').find(v => v.type === 'ACDBDATATABLE')!
    const t = dxfDataTable(r)
    expect(dxfValue(r, 100)).toBe('ACDBDATATABLE')
    expect(() => setDxfDataTable(d, r, { ...t, recordType: 'DATATABLE' })).toThrow()
    setDxfDataTable(d, r, { name: 'B', version: 2, columns: t.columns })
    expect(dxfDataTable(dxfHandles(d).get(String(dxfValue(r, 5)))!)).toEqual({ ...t, name: 'B' })
  })
})
