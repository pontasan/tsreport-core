import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, appendDxfNamedObject, dxfDictionaryEntry, dxfDictionaryIndex,
  dxfDisplayLinks, dxfNamedObject, dxfNamedObjectGroups, dxfObjectLinks, dxfRedrawOrder, renameDxfDictionaryEntry,
  setDxfDictionaryDefault, setDxfNamedData, removeDxfNamedObject, dxfClasses, dxfHandles, dxfRecords, dxfValue,
  type DxfDocument, type DxfEntityGroup, type DxfRecord, type DxfSortTable, type DxfXRecord, type DxfNamedObject
} from '../../src/index.js'

const payload: DxfXRecord = { type: 'XRECORD', cloning: 1, groups: [{ code: 102, value: 'START' }, { code: 100, value: 'data' }, { code: 330, value: '0' }, { code: 90, value: 14 }, { code: 90, value: 15 }, { code: 310, value: new Uint8Array([3, 1, 2]) }] }
const group: DxfEntityGroup = { type: 'GROUP', description: 'Set', selectable: true, unnamed: false, members: [] }
const get = (doc: DxfDocument, id: string) => dxfHandles(doc).get(id)!
const key = (r: DxfRecord) => String(dxfValue(r, 5))
function diagram() {
  return createDxf({ entities: [{ type: 'POINT', point: [1, 2] }, { type: 'LINE', start: [3, 4], end: [5, 6] }, { type: 'CIRCLE', center: [7, 8], radius: 4 }] })
}

describe('DXF named object records', () => {
  for (const format of ['ascii', 'binary'] as const) it('round-trips nested entries in ' + format, () => {
    const doc = diagram()
    const id = appendDxfNamedObject(doc, ['A', 'B', 'C'], payload)
    const second = appendDxfNamedObject(doc, ['a', 'B', 'D'], payload)
    const copy = readDxf(writeDxf(doc, { format }))
    const index = dxfDictionaryIndex(copy)
    expect(index.issues).toEqual([])
    const parent = dxfDictionaryEntry(index, ['a', 'b'])!
    const first = dxfDictionaryEntry(index, ['c'], key(parent))!
    expect(key(first)).toBe(id)
    expect(dxfNamedObject(first)).toMatchObject({ handle: id, owner: key(parent), reactors: [key(parent)], data: payload })
    expect(dxfObjectLinks(first)).toEqual({ owner: key(parent), reactors: [key(parent)] })
    renameDxfDictionaryEntry(copy, parent, 'c', 'Item')
    const updated = dxfDictionaryIndex(copy)
    expect(dxfDictionaryEntry(updated, ['A', 'B', 'C'])).toBeUndefined()
    expect(key(dxfDictionaryEntry(updated, ['A', 'B', 'item'])!)).toBe(id)
    expect(key(dxfDictionaryEntry(updated, ['A', 'B', 'd'])!)).toBe(second)
    expect(() => renameDxfDictionaryEntry(copy, parent, 'Item', 'D')).toThrow()
    setDxfNamedData(copy, first, { ...payload, groups: [{ code: 1, value: 'New' }] })
    expect(dxfValue(get(copy, id), 1)).toBe('New')
    expect(() => setDxfNamedData(copy, first, payload)).toThrow()
  })
  it('retains XDATA independently of the application payload and cloning flag', () => {
    const legacy: DxfNamedObject = {
      handle: 'BA', owner: 'AB', reactors: ['CD'], extension: '66',
      data: { type: 'XRECORD', groups: [{ code: 280, value: 4 }, { code: 1000, value: 'legacy' }] },
      xdata: [{ application: 'Example', groups: [{ code: 1002, value: '{' }, { code: 1070, value: 2 }, { code: 1002, value: '}' }] }]
    }
    const fields = dxfNamedObjectGroups(legacy, 'AC1014')
    const r = { type: 'XRECORD', groups: fields, start: 0, end: fields.length }
    expect(dxfNamedObject(r, 'AC1014')).toEqual(legacy)
    expect(() => dxfNamedObjectGroups(legacy)).toThrow()
    expect(() => dxfNamedObjectGroups({ ...legacy, data: payload }, 'AC1014')).toThrow()
    for (const code of [0, 5, 105, 999, 1001]) expect(() => dxfNamedObjectGroups({ handle: '8', data: { ...payload, groups: [{ code, value: 'A' }] } })).toThrow()
    expect(() => dxfNamedObjectGroups({ ...legacy, data: payload, xdata: [{ application: 'A', groups: [{ code: 1002, value: '{' }] }] })).toThrow()
  })
  it('updates dictionary variables and extension dictionaries without changing the common owner', () => {
    const doc = diagram()
    const id = appendDxfNamedObject(doc, ['ACDBVARIABLEDICTIONARY', 'Mode'], { type: 'DICTIONARYVAR', value: '1', schema: 0 })
    setDxfNamedData(doc, get(doc, id), { type: 'DICTIONARYVAR', value: '2', schema: 0 })
    expect(dxfNamedObject(get(doc, id)).data).toEqual({ type: 'DICTIONARYVAR', value: '2', schema: 0 })
    const entity = dxfRecords(doc)[0]!, owner = dxfObjectLinks(entity).owner
    const attached = appendDxfNamedObject(doc, ['Metadata', 'Tag'], payload, entity)
    expect(() => appendDxfNamedObject(doc, ['Other'], payload, entity)).toThrow()
    appendDxfNamedObject(doc, ['Other'], payload, dxfRecords(doc)[0]!)
    const after = dxfObjectLinks(dxfRecords(doc)[0]!)
    expect(after.owner).toBe(owner)
    const index = dxfDictionaryIndex(doc)
    expect(index.directories.get(after.extension!)!.hardOwner).toBe(true)
    expect(key(dxfDictionaryEntry(index, ['Metadata', 'Tag'], after.extension)!)).toBe(attached)
    expect(index.issues).toEqual([])
  })
  it('preserves dictionary defaults and refuses to delete a live reference', () => {
    const doc = diagram()
    const dir = appendDxfNamedObject(doc, ['Styles'], { type: 'ACDBDICTIONARYWDFLT', entries: [], defaultHandle: '0', cloning: 1 })
    const id = appendDxfNamedObject(doc, ['Styles', 'One'], { type: 'ACDBPLACEHOLDER' })
    setDxfDictionaryDefault(doc, get(doc, dir), 'One')
    renameDxfDictionaryEntry(doc, get(doc, dir), 'One', 'Two')
    expect(dxfNamedObject(get(doc, dir)).data).toMatchObject({ defaultHandle: id })
    expect(() => removeDxfNamedObject(doc, get(doc, id))).toThrow()
    expect(() => removeDxfNamedObject(doc, get(doc, dir))).toThrow()
    setDxfDictionaryDefault(doc, get(doc, dir), null)
    const x = appendDxfNamedObject(doc, ['Reference'], { ...payload, groups: [{ code: 340, value: id }] })
    const before = writeDxf(doc)
    expect(() => removeDxfNamedObject(doc, get(doc, id))).toThrow()
    expect(writeDxf(doc)).toEqual(before)
    removeDxfNamedObject(doc, get(doc, x))
    removeDxfNamedObject(doc, get(doc, id))
    removeDxfNamedObject(doc, get(doc, dir))
    expect(dxfDictionaryIndex(doc).issues).toEqual([])
    expect(dxfClasses(doc).map(c => c.instances)).toEqual([0, 0])
  })
  it('detects a cycle, missing objects and conflicting ownership', () => {
    const d = diagram()
    appendDxfNamedObject(d, ['A', 'B', 'C'], payload)
    const index = dxfDictionaryIndex(d), a = key(dxfDictionaryEntry(index, ['A'])!)
    const b = dxfDictionaryEntry(index, ['A', 'B'])!
    const ref = b.groups.find(g => g.code === 350)!
    ref.value = a
    expect(dxfDictionaryIndex(d).issues.map(p => p.kind)).toEqual(expect.arrayContaining(['cycle', 'multiple', 'owner']))
    ref.value = 'FFFF'
    expect(dxfDictionaryIndex(d).issues.map(p => p.kind)).toEqual(['missing'])
    expect(() => dxfDictionaryEntry(dxfDictionaryIndex(d), ['A', 'B', 'C'])).toThrow()
  })
  it('checks keys and values before mutating a drawing', () => {
    const d = diagram(), start = writeDxf(d)
    expect(() => appendDxfNamedObject(d, ['A', ''], payload)).toThrow()
    expect(() => appendDxfNamedObject(d, ['A', 'B'], { ...payload, cloning: 6 })).toThrow()
    expect(() => appendDxfNamedObject(d, ['A'], { type: 'DICTIONARY', entries: [{ name: 'B', hard: false, handle: 'CC' }] })).toThrow()
    expect(() => appendDxfNamedObject(d, ['A'], { type: 'DICTIONARYVAR', schema: 1, value: '2' })).toThrow()
    expect(() => appendDxfNamedObject(createDxf({ version: 'AC1009' }), ['A'], payload)).toThrow()
    expect(writeDxf(d)).toEqual(start)
  })
})

describe('DXF group membership and display order', () => {
  it('keeps group reactors synchronized on add, edit and removal', () => {
    const d = diagram(), [x, y, z] = dxfRecords(d).map(key) as [string, string, string]
    const owner = dxfObjectLinks(get(d, x)).owner
    const a = appendDxfNamedObject(d, ['ACAD_GROUP', 'A'], { ...group, members: [x, y] })
    const b = appendDxfNamedObject(d, ['ACAD_GROUP', 'B'], { ...group, members: [y, z] })
    expect(dxfObjectLinks(get(d, y))).toMatchObject({ reactors: [a, b], owner })
    setDxfNamedData(d, get(d, a), { ...group, members: [x, z], selectable: false })
    expect(dxfObjectLinks(get(d, y)).reactors).toEqual([b])
    expect(dxfObjectLinks(get(d, z)).reactors).toEqual([b, a])
    removeDxfNamedObject(d, get(d, b))
    expect(dxfObjectLinks(get(d, y))).toEqual({ owner, reactors: [] })
    expect(dxfObjectLinks(get(d, z)).reactors).toEqual([a])
    const index = dxfDisplayLinks(readDxf(writeDxf(d)))
    expect(index.issues).toEqual([])
    expect(index.groups.get(a)).toMatchObject({ members: [x, z], selectable: false })
  })
  it('reports broken backlinks and rejects invalid membership atomically', () => {
    const d = diagram(), member = key(dxfRecords(d)[0]!)
    const id = appendDxfNamedObject(d, ['ACAD_GROUP', 'A'], { ...group, members: [member] })
    const original = writeDxf(d)
    for (const members of [[member, member], ['FFFF'], [id]]) expect(() => setDxfNamedData(d, get(d, id), { ...group, members })).toThrow()
    expect(writeDxf(d)).toEqual(original)
    get(d, member).groups.find(g => g.code === 330)!.value = 'FFFF'
    expect(dxfDisplayLinks(d).issues).toEqual([{ kind: 'reactor', handle: id, target: member }])
  })
  it('uses numeric sort handles, keeps ties stable and leaves zero last', () => {
    const d = diagram(), [x, y, z] = dxfRecords(d).map(key) as [string, string, string]
    const block = dxfObjectLinks(get(d, x)).owner!
    appendDxfNamedObject(d, ['ACAD_GROUP', 'Items'], { ...group, members: [x, y, z] })
    const order: DxfSortTable = { type: 'SORTENTSTABLE', block, entries: [{ entity: x, sort: '0' }, { entity: y, sort: 'FFFFFFFFFFFFFFFF' }, { entity: z, sort: 'FFFFFFFFFFFFFFFE' }] }
    const id = appendDxfNamedObject(d, ['ACAD_SORTENTS'], order)
    const copy = readDxf(writeDxf(d, { format: 'binary' }))
    expect(dxfDisplayLinks(copy).issues).toEqual([])
    const t = dxfDisplayLinks(copy).orders.get(id)!
    expect(dxfRedrawOrder(t, dxfRecords(copy)).map(key)).toEqual([z, y, x])
    appendDxfNamedObject(copy, ['More'], payload)
    setDxfNamedData(copy, get(copy, id), { ...t, entries: [{ entity: x, sort: y }, { entity: z, sort: '1' }] })
    expect(dxfRedrawOrder(dxfDisplayLinks(copy).orders.get(id)!, dxfRecords(copy)).map(key)).toEqual([z, x, y])
    expect(() => setDxfNamedData(copy, get(copy, id), { ...t, entries: [{ entity: 'FFFF', sort: 'AA' }] })).toThrow()
    expect(() => appendDxfNamedObject(copy, ['ACAD_SORTENTS'], t)).toThrow()
  })
})

