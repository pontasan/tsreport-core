import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfClasses, dxfRecords, dxfHandles, dxfObjectLinks, dxfValue, dxfDictionaryIndex,
  appendDxfDefinition, appendDxfEntity, dxfAttachments, dxfExternalDefinition, dxfExternalDefinitionFields,
  dxfCoordinationModel, dxfCoordinationModelFields, dxfCoordinationPoint, dxfCoordinationBounds, dxfTransformCoordinationModel,
  setDxfCoordinationModel, setDxfExternalDefinition, rebindDxfAttachment, removeDxfDefinition, removeDxfDanglingImageReactors, dxfHeader, dxfProxyGraphics, setDxfProxyGraphics,
  dxfPlacements, dxfTransformPoint, dxfRaster, dxfUnderlay, dxfImageReactor,
  type DxfCoordinationModel, type DxfCoordinationDefinition, type DxfDocument, type DxfRecord, type DxfGroup,
  type DxfImageDefinition, type DxfUnderlayDefinition, type DxfRaster, type DxfUnderlay
} from '../../src/index.js'

const definition: DxfCoordinationDefinition = { type: 'ACDBNAVISWORKSMODELDEF', file: '../構造/site.nwd', min: [-2, 0, -1], max: [4, 5, 0], loadOnOpen: true, showHost: false }
const model: DxfCoordinationModel = { type: 'COORDINATION MODEL', definitionKey: ['Links', 'Part'], transform: [0, -2, 0, 4, 3, 0, 0, 5, 0, 0, -1, 6, 0, 0, 0, 1], unitFactor: 0.5 }
const entry = { key: ['Links', 'part'], definition }
const image: DxfImageDefinition = { type: 'IMAGEDEF', file: 'a.png', size: [10, 10], pixelSize: [1, 1], loaded: true, units: 2 }
const raster: DxfRaster = { type: 'IMAGE', definitionKey: 'A', size: [10, 10], position: [3, 4], u: [1, 0], v: [0, 1] }
const underlay: DxfUnderlayDefinition = { type: 'PDFDEFINITION', file: 'a.pdf', name: '1' }
const sheet: DxfUnderlay = { type: 'PDFUNDERLAY', definitionKey: 'A', position: [1, 2], boundary: [[0, 0], [1, 3]] }

function rec(type: string, groups: DxfGroup[]): DxfRecord { return { type, start: 0, end: groups.length, groups } }
const get = (doc: DxfDocument, id: string) => dxfHandles(doc).get(id)!
const read = (doc: DxfDocument, format: 'ascii' | 'binary') => readDxf(writeDxf(doc, { format }))

describe('DXF coordination models', () => {
  for (const version of ['AC1027', 'AC1032'] as const) for (const format of ['ascii', 'binary'] as const) {
    it('creates and appends named placements in ' + version + ' ' + format, () => {
      const d = createDxf({
        version, definitions: [entry], blocks: [{ name: 'Content', entities: [model] }],
        entities: [{ type: 'INSERT', name: 'Content', position: [10, 20] }], paperSpace: [{ ...model, group70: 0 }]
      })
      const doc = read(d, format)
      const newId = appendDxfDefinition(doc, { key: 'other', definition: { ...definition, group70: 1 } })
      const entity = appendDxfEntity(doc, { ...model, definitionKey: 'Other', definitionHandle: 'BAD' })
      const saved = read(doc, format)
      const scan = dxfAttachments(saved)
      expect(scan.issues).toEqual([])
      expect(scan.definitions).toHaveLength(2)
      expect(scan.definitions.find(d => d.handle === newId)).toEqual({ handle: newId, key: 'other', definition: { ...definition, group70: 1 } })
      expect(scan.definitions.find(d => d.handle !== newId)).toMatchObject({ key: entry.key, definition })
      expect(scan.references.map(r => [r.section, r.reference.definitionKey])).toEqual([['BLOCKS', entry.key], ['ENTITIES', entry.key], ['ENTITIES', 'other']])
      expect(dxfValue(get(saved, newId), 0)).toBe('AcDbNavisworksModelDef')
      expect(dxfValue(get(saved, entity), 0)).toBe('Coordination Model')
      expect(dxfCoordinationModel(get(saved, entity)).definitionHandle).toBe(newId)
      const cls = dxfClasses(saved)
      expect(cls.filter(c => /coordination model/i.test(c.name))).toMatchObject([{ name: 'Coordination Model', instances: 3, isEntity: true }])
      expect(cls.filter(c => /modeldef/i.test(c.name))).toMatchObject([{ instances: 2, isEntity: false }])
      expect(dxfDictionaryIndex(saved).issues).toEqual([])
      const placed = [...dxfPlacements(saved)].find(p => p.sequence.header.type === 'COORDINATION MODEL')!
      const mapped = dxfCoordinationPoint(dxfCoordinationModel(placed.sequence.header), [2, 4, 0], 'source')
      expect(dxfTransformPoint(placed.transform, mapped)).toEqual([10, 28, 6])
    })
    it('changes parameters, rebinds by name and deletes unused definitions in ' + version + ' ' + format, () => {
      const doc = createDxf({ version, definitions: [entry, { key: 'other', definition }], entities: [{ ...model, extra: [{ code: 1001, value: 'APP' }, { code: 1000, value: 'text' }] }] })
      const defs = dxfAttachments(doc).definitions
      const left = defs.find(d => Array.isArray(d.key))!.handle
      const right = defs.find(d => d.key === 'other')!.handle
      const row = () => dxfRecords(doc)[0]!
      const xdata = row().groups.slice(-2)
      setDxfProxyGraphics(doc, row(), { sizeCode: 160, commands: [] })
      const moved = dxfTransformCoordinationModel(dxfCoordinationModel(row()), [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3])
      setDxfCoordinationModel(doc, row(), moved)
      expect(dxfProxyGraphics(row())).toBeUndefined()
      expect(row().groups.slice(-2)).toEqual(xdata)
      expect(() => removeDxfDefinition(doc, get(doc, left!))).toThrow(/referenced/)
      rebindDxfAttachment(doc, row(), 'OTHER')
      removeDxfDefinition(doc, get(doc, left!))
      setDxfExternalDefinition(doc, get(doc, right!), { ...definition, loadOnOpen: false, showHost: true, file: 'new.nwc' })
      const saved = read(doc, format)
      expect(dxfHandles(saved).has(left!)).toBe(false)
      expect(dxfClasses(saved).find(c => c.name.endsWith('ModelDef'))?.instances).toBe(1)
      expect(dxfExternalDefinition(get(saved, right!))).toMatchObject({ loadOnOpen: false, showHost: true, file: 'new.nwc' })
      expect(dxfAttachments(saved).issues).toEqual([])
      expect(dxfCoordinationModel(dxfRecords(saved)[0]!)).toEqual({ ...moved, definitionHandle: right })
    })
  }
  it('reads repeated 290 flags and optional 70 independently of one another', () => {
    const body = [{ code: 100, value: 'AcDbNavisworksModelDef' }, { code: 70, value: 2 }, { code: 1, value: 'site.nwc' },
    { code: 290, value: false }, ...[10, 20, 30, 11, 21, 31].map((code, i) => ({ code, value: i })), { code: 290, value: true }]
    const r = rec(definition.type, body)
    expect(dxfExternalDefinition(r)).toEqual({ ...definition, file: 'site.nwc', group70: 2, loadOnOpen: false, showHost: true, min: [0, 1, 2], max: [3, 4, 5] })
    expect(dxfExternalDefinitionFields(dxfExternalDefinition(r))).toEqual(body)
    body.pop()
    expect(() => dxfExternalDefinition(r)).toThrow(/290/)
  })
  it('uses the unit factor exactly once if requested and transforms all eight corners', () => {
    expect(dxfCoordinationPoint(model, [2, 4, -3], 'source')).toEqual([0, 8, 7.5])
    expect(dxfCoordinationPoint(model, [2, 4, -3], 'matrix')).toEqual([-4, 11, 9])
    expect(dxfCoordinationBounds(model, definition, 'matrix')).toEqual({ min: [-6, -1, 6], max: [4, 17, 7] })
    expect(dxfCoordinationBounds(model, definition, 'source')).toEqual({ min: [-1, 2, 6], max: [4, 11, 6.5] })
    const projective = { ...model, transform: [...model.transform.slice(0, 12), 1, 0, 0, 1] }
    expect(dxfCoordinationPoint(projective, [1, 2, 0], 'matrix')).toEqual([0, 4, 3])
    expect(() => dxfCoordinationPoint(projective, [-1, 2, 0], 'matrix')).toThrow(/projection/)
    expect(() => dxfCoordinationBounds(projective, definition, 'matrix')).toThrow(/Unbounded/)
    const shifted = dxfTransformCoordinationModel(projective, [1, 0, 0, 2, 0, 1, 0, 4, 0, 0, 1, -3])
    expect(dxfCoordinationPoint(shifted, [1, 2, 0], 'matrix')).toEqual([2, 8, 0])
  })
  it('rejects malformed placements and leaves drawing links unchanged on failed edits', () => {
    const doc = createDxf({ definitions: [entry], entities: [model] })
    const r = dxfRecords(doc)[0]!, data = dxfCoordinationModel(r)
    const fields = dxfCoordinationModelFields(data)
    expect(fields.filter(g => g.code === 40)).toHaveLength(17)
    expect(() => dxfCoordinationModel(rec(model.type, fields.slice(0, -1)))).toThrow()
    expect(() => dxfCoordinationModel(rec(model.type, [...fields, { code: 40, value: 1 }]))).toThrow()
    expect(() => createDxf({ version: 'AC1024', definitions: [entry] })).toThrow(/AC1027/)
    expect(() => createDxf({ entities: [model] })).toThrow(/definition/)
    const before = writeDxf(doc)
    expect(() => appendDxfDefinition(doc, entry)).toThrow(/Duplicate/)
    expect(() => setDxfCoordinationModel(doc, r, { ...data, definitionHandle: 'AC' })).toThrow(/rebind/)
    expect(() => setDxfCoordinationModel(doc, r, { ...data, definitionKey: 'not found' })).toThrow(/key/)
    expect(() => setDxfCoordinationModel(doc, r, { ...data, transform: [0] })).toThrow(/16/)
    expect(() => setDxfCoordinationModel(doc, r, { ...data, unitFactor: 0 })).toThrow()
    expect(() => rebindDxfAttachment(doc, r, 'unknown')).toThrow()
    expect(writeDxf(doc)).toEqual(before)
    r.groups.find(g => g.code === 340)!.value = 'FFF'
    expect(dxfAttachments(doc).issues.map(i => i.reason)).toEqual(['unresolved definition'])
  })
})

describe('DXF external definition lifecycle', () => {
  it('keeps unresolved reactor IDs reserved until explicitly removed', () => {
    const doc = createDxf({ definitions: [{ key: 'A', definition: image }], entities: [raster] })
    const id = dxfAttachments(doc).definitions[0]!.handle
    const r = get(doc, id), before = dxfObjectLinks(r)
    const next = String(dxfHeader(doc, '$HANDSEED')[0]!.value)
    const end = r.groups.findIndex(g => g.code === 102 && g.value === '}')
    doc.groups.splice(r.start + end, 0, { code: 330, value: '00' + next.toLowerCase() }, { code: 330, value: 'FFFF' })
    const original = writeDxf(doc)
    expect(dxfAttachments(doc).issues).toEqual([next, 'FFFF'].map(target => ({ handle: id, target, reason: 'dangling image reactor' })))
    expect(writeDxf(doc)).toEqual(original)
    expect(appendDxfEntity(doc, { type: 'POINT', point: [1, 2] })).not.toBe(next)
    expect(dxfHandles(doc).has(next)).toBe(false)
    expect(removeDxfDanglingImageReactors(doc, get(doc, id))).toEqual([next, 'FFFF'])
    expect(dxfObjectLinks(get(doc, id))).toEqual(before)
    expect(removeDxfDanglingImageReactors(doc, get(doc, id))).toEqual([])
    expect(dxfAttachments(read(doc, 'binary')).issues).toEqual([])
  })
  for (const [source, placement] of [[image, raster], [underlay, sheet]] as const) {
    it('moves reverse links for ' + source.type + ' and clears only dependent caches', () => {
      const doc = createDxf({ definitions: [{ key: 'A', definition: source }, { key: 'B', definition: source }], entities: [placement, placement] })
      const [a, b] = dxfAttachments(doc).definitions.map(v => v.handle)
      const current = () => dxfRecords(doc)[0]!, second = () => dxfRecords(doc)[1]!
      const reactor = placement.type === 'IMAGE' ? dxfRaster(current()).reactorHandle! : String(dxfValue(current(), 5))
      const first = String(dxfValue(current(), 5))
      setDxfProxyGraphics(doc, current(), { sizeCode: 160, commands: [] })
      rebindDxfAttachment(doc, current(), 'b')
      expect(dxfProxyGraphics(current())).toBeUndefined()
      expect(dxfObjectLinks(get(doc, a!)).reactors).not.toContain(reactor)
      expect(dxfObjectLinks(get(doc, b!)).reactors).toContain(reactor)
      if (placement.type === 'IMAGE') expect(dxfImageReactor(get(doc, reactor)).imageHandle).toBe(first)
      else expect(dxfUnderlay(current()).boundary).toEqual(sheet.boundary)
      setDxfProxyGraphics(doc, current(), { sizeCode: 160, commands: [] })
      setDxfProxyGraphics(doc, second(), { sizeCode: 160, commands: [] })
      setDxfExternalDefinition(doc, get(doc, b!), { ...source, file: 'changed' })
      expect(dxfProxyGraphics(current())).toBeUndefined()
      expect(dxfProxyGraphics(second())).toBeDefined()
      expect(() => removeDxfDefinition(doc, get(doc, a!))).toThrow(/referenced/)
      rebindDxfAttachment(doc, second(), 'B')
      removeDxfDefinition(doc, get(doc, a!))
      const out = read(doc, 'binary')
      expect(dxfAttachments(out).issues).toEqual([])
      expect(dxfAttachments(out).references.map(r => r.reference.definitionKey)).toEqual(['B', 'B'])
      expect(dxfExternalDefinition(get(out, b!)).file).toBe('changed')
    })
  }
})
