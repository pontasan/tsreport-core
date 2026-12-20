import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfHandles, dxfClasses, dxfValue, dxfRecords, dxfTables, dxfObjectData, dxfObjectFields,
  dxfLayerLinks, dxfObjectLinks, appendDxfLayerIndex, appendDxfLayerFilter, refreshDxfLayerIndex,
  appendDxfEntity, dxfFilterBlockLayers, setDxfObjectData, dxfDictionaryEntry, dxfDictionaryIndex,
  type DxfDocument, type DxfLayerFilter, type DxfLayerIndex
} from '../../src/index.js'

function block(doc: DxfDocument, name = '*MODEL_SPACE') {
  return dxfTables(doc).find(t => t.name === 'BLOCK_RECORD')!.records.find(r => String(dxfValue(r, 2)).toUpperCase() === name)!
}
const filter: DxfLayerFilter = { type: 'LAYER_FILTER', layers: ['a', 'C'] }
const stamp = 2460111.5

describe('DXF layer indexes and filters', () => {
  for (const version of ['AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
    for (const format of ['ascii', 'binary'] as const) {
      it('builds lists for direct block members in ' + version + ' ' + format, () => {
        const doc = createDxf({
          version, blocks: [{
            name: 'Part', entities: [
              { type: 'POINT', point: [0, 0], layer: 'A' },
              { type: 'POLYLINE', vertices: [[0, 0], [1, 1]], layer: 'B' },
              { type: 'POINT', point: [0, 5], layer: 'C' },
              { type: 'POINT', point: [1, 2], layer: 'A' }
            ]
          }], entities: [{ type: 'INSERT', name: 'Part', position: [3, 5], layer: 'A' }]
        })
        const id = appendDxfLayerIndex(doc, block(doc, 'PART'), ['Indexes', 'Layer'], stamp)
        const fid = appendDxfLayerFilter(doc, dxfRecords(doc)[0]!, ['Filters', 'Layer'], filter)
        const out = readDxf(writeDxf(doc, { format }))
        const ids = dxfHandles(out), idx = ids.get(id)!, f = ids.get(fid)!
        const target = block(out, 'PART')
        const dict = dxfDictionaryIndex(out)
        expect(dict.issues).toEqual([])
        expect(dxfDictionaryEntry(dict, ['Indexes', 'Layer'], dxfObjectLinks(target).extension)?.start).toBe(idx.start)
        expect(dxfDictionaryEntry(dict, ['Filters', 'Layer'], dxfObjectLinks(dxfRecords(out)[0]!).extension)?.start).toBe(f.start)
        expect(dxfLayerLinks(out, f).issues).toEqual([])
        expect(dxfObjectData(f)).toEqual(filter)
        const { rows, issues } = dxfLayerLinks(out, idx)
        expect(issues).toEqual([])
        expect(rows.map(r => [r.name, r.entities.map(e => e.type)])).toEqual([['A', ['POINT', 'POINT']], ['B', ['POLYLINE']], ['C', ['POINT']]])
        expect(rows.map(r => dxfObjectLinks(r.buffer!).owner)).toEqual([id, id, id])
        expect(dxfFilterBlockLayers(out, target, filter).map(r => dxfValue(r, 20))).toEqual([0, 5, 2])
        expect(dxfFilterBlockLayers(out, target, { ...filter, layers: [] })).toEqual([])
        expect(dxfObjectData(idx)).toMatchObject({ timestamp: stamp, entries: [{ count: 2 }, { count: 1 }, { count: 1 }] })
        const classes = dxfClasses(out)
        for (const [name, n] of [['IDBUFFER', 3], ['LAYER_FILTER', 1], ['LAYER_INDEX', 1]] as const) {
          const entry = classes.find(c => c.name === name)!
          expect(entry.isEntity).toBe(false)
          expect(entry.instances).toBe(version >= 'AC1018' ? n : undefined)
        }
      })
    }
  }
  it('refreshes by owner, retaining existing buffer handles and keeping empty lists', () => {
    const doc = createDxf({ entities: [{ type: 'POINT', point: [0, 0], layer: 'First' }], paperSpace: [{ type: 'POINT', point: [9, 0] }] })
    const id = appendDxfLayerIndex(doc, block(doc), ['Layer'], stamp)
    const r = () => dxfHandles(doc).get(id)!
    const before = r(), buffer = dxfValue(dxfLayerLinks(doc, before).rows[0]!.buffer!, 5)
    appendDxfEntity(doc, { type: 'POINT', point: [3, 4], layer: 'New' })
    dxfRecords(doc)[0]!.groups.find(g => g.code === 8)!.value = 'New'
    expect(() => refreshDxfLayerIndex(doc, before, stamp)).toThrow(/Stale/)
    refreshDxfLayerIndex(doc, r(), stamp + 1)
    expect(dxfObjectData(r())).toMatchObject({ timestamp: stamp + 1, entries: [{ layer: 'First', buffer, count: 0 }, { layer: 'New', count: 2 }] })
    expect(dxfLayerLinks(doc, r()).issues).toEqual([])
    expect(dxfClasses(doc).find(c => c.name === 'IDBUFFER')?.instances).toBe(2)
    const a = writeDxf(doc)
    refreshDxfLayerIndex(doc, r(), stamp + 1)
    expect(writeDxf(doc)).toEqual(a)
  })
  it('reports broken links without normalizing them and refuses to modify foreign buffers', () => {
    const doc = createDxf({ entities: [{ type: 'POINT', point: [0, 0], layer: 'A' }] })
    const id = appendDxfLayerIndex(doc, block(doc), ['Layer'], stamp)
    const r = () => dxfHandles(doc).get(id)!
    const row = dxfLayerLinks(doc, r()).rows[0]!
    const ref = String(dxfValue(row.entities[0]!, 5))
    setDxfObjectData(doc, row.buffer!, { type: 'IDBUFFER', references: [ref, ref, 'FFFF'] })
    const buffer = dxfLayerLinks(doc, r()).rows[0]!.buffer!
    buffer.groups.find(g => g.code === 330)!.value = 'F0'
    const item = dxfObjectData(r()) as DxfLayerIndex
    setDxfObjectData(doc, r(), { ...item, entries: [{ ...item.entries[0]!, layer: 'Other' }, { layer: '0', buffer: 'FFFF', count: 0 }] })
    expect(dxfLayerLinks(doc, r()).issues.map(v => v.kind)).toEqual(['layer', 'owner', 'count', 'wrongLayer', 'duplicateEntity', 'wrongLayer', 'entity', 'buffer'])
    const before = writeDxf(doc)
    expect(() => refreshDxfLayerIndex(doc, r(), stamp)).toThrow(/entry/)
    expect(writeDxf(doc)).toEqual(before)
  })
  it('rejects invalid fields, paths and duplicate indexes before applying edits', () => {
    const doc = createDxf()
    const idx: DxfLayerIndex = { type: 'LAYER_INDEX', timestamp: stamp, entries: [] }
    expect(() => dxfObjectFields({ ...idx, timestamp: Infinity })).toThrow()
    expect(() => dxfObjectFields({ ...idx, entries: [{ layer: 'A', buffer: 'ZZ', count: 0 }] })).toThrow()
    expect(() => dxfObjectFields({ ...idx, entries: [{ layer: 'A', buffer: '1', count: -1 }] })).toThrow()
    expect(() => dxfObjectFields({ ...filter, layers: [''] })).toThrow()
    expect(() => appendDxfLayerIndex(doc, block(doc), [], stamp)).toThrow(/path/)
    const id = appendDxfLayerIndex(doc, block(doc), ['Layer'], stamp)
    const before = writeDxf(doc)
    expect(() => appendDxfLayerIndex(doc, block(doc), ['layer'], stamp)).toThrow(/Duplicate/)
    expect(() => appendDxfLayerFilter(doc, block(doc), ['filters'], filter)).toThrow(/INSERT/)
    expect(writeDxf(doc)).toEqual(before)
    appendDxfEntity(doc, { type: 'POINT', point: [0, 0] })
    refreshDxfLayerIndex(doc, dxfHandles(doc).get(id)!, stamp)
    expect(dxfLayerLinks(doc, dxfHandles(doc).get(id)!).rows).toHaveLength(1)
  })
})
