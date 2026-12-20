import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfSections, dxfValue, dxfVersion, type DxfRecord } from './document.js'
import { dxfHandles, dxfSequences, dxfTables } from './sections.js'
import { objectId, objectOwner, recordId, extensionId } from './namedobjects.js'
import { dxfObjectData, dxfObjectFields, updatedObjectFields, type DxfLayerFilter, type DxfLayerIndex } from './objects.js'
import { planNamedBody, validRecord } from './directories.js'
import { drawingEdit } from './drawing.js'
import { tag } from './fields.js'

export interface DxfLayerLinks {
  rows: { name: string; layer?: DxfRecord; buffer?: DxfRecord; entities: DxfRecord[] }[]
  issues: { row: number; kind: 'layer' | 'buffer' | 'owner' | 'count' | 'entity' | 'wrongLayer' | 'duplicateBuffer' | 'duplicateEntity'; target: string }[]
}

function layerTable(doc: DxfDocument) {
  const result = new Map<string, DxfRecord>()
  for (const r of dxfTables(doc).find(t => t.name === 'LAYER')?.records ?? []) {
    const name = dxfValue(r, 2)
    if (typeof name !== 'string') throw new SyntaxError('Missing DXF layer name')
    const key = name.toUpperCase()
    if (result.has(key)) throw new SyntaxError('Duplicate DXF layer ' + name)
    result.set(key, r)
  }
  return result
}

function members(doc: DxfDocument) {
  const records: DxfRecord[] = []
  for (const section of ['BLOCKS', 'ENTITIES']) {
    for (const { header } of dxfSequences(dxfRecords(doc, section))) {
      if (header.type !== 'BLOCK' && header.type !== 'ENDBLK') records.push(header)
    }
  }
  return records
}

function layerOf(record: DxfRecord) {
  const name = dxfValue(record, 8)
  if (typeof name !== 'string') throw new SyntaxError('Missing DXF entity layer')
  return name.toUpperCase()
}

/** Inspect stored references without rewriting unresolved names, handles or counts. */
export function dxfLayerLinks(doc: DxfDocument, record: DxfRecord): DxfLayerLinks {
  validRecord(doc, record)
  const data = dxfObjectData(record)
  if (data.type !== 'LAYER_FILTER' && data.type !== 'LAYER_INDEX') throw new RangeError('Expected DXF layer index or filter')
  const rows: DxfLayerLinks['rows'] = [], issues: DxfLayerLinks['issues'] = []
  const layers = layerTable(doc)
  function add(name: string) {
    const layer = layers.get(name.toUpperCase())
    if (!layer) issues.push({ row: rows.length, kind: 'layer', target: name })
    const result: DxfLayerLinks['rows'][number] = { name, layer, entities: [] }
    rows.push(result)
    return result
  }
  if (data.type === 'LAYER_FILTER') {
    for (const name of data.layers) add(name)
    return { rows, issues }
  }
  const handles = dxfHandles(doc), entities = new Set(members(doc).map(r => r.start))
  const owner = recordId(record), seen = new Set<string>(), seenMembers = new Set<string>()
  for (const [row, entry] of data.entries.entries()) {
    const result = add(entry.layer), target = objectId(entry.buffer)
    if (seen.has(target)) issues.push({ row, kind: 'duplicateBuffer', target })
    seen.add(target)
    const buffer = handles.get(target)
    if (buffer?.type !== 'IDBUFFER') {
      issues.push({ row, kind: 'buffer', target })
      continue
    }
    result.buffer = buffer
    if (objectOwner(buffer) !== owner) issues.push({ row, kind: 'owner', target })
    const item = dxfObjectData(buffer)
    if (item.type !== 'IDBUFFER') throw new SyntaxError('Expected DXF IDBUFFER')
    if (entry.count !== item.references.length) issues.push({ row, kind: 'count', target })
    for (const id of item.references) {
      const key = objectId(id), r = handles.get(key)
      if (seenMembers.has(key)) issues.push({ row, kind: 'duplicateEntity', target: key })
      seenMembers.add(key)
      if (!r || !entities.has(r.start)) {
        issues.push({ row, kind: 'entity', target: key })
        continue
      }
      if (layerOf(r) !== entry.layer.toUpperCase()) issues.push({ row, kind: 'wrongLayer', target: key })
      result.entities.push(r)
    }
  }
  return { rows, issues }
}

export function appendDxfLayerFilter(doc: DxfDocument, insert: DxfRecord, path: readonly string[], filter: DxfLayerFilter): string {
  if (insert.type !== 'INSERT' || filter.type !== 'LAYER_FILTER') throw new RangeError('Expected DXF INSERT and layer filter')
  const { edit, id } = planNamedBody(doc, 'LAYER_FILTER', path, dxfObjectFields(filter), insert)
  edit.commit('LAYER_FILTER', false)
  return id
}

/** Apply the layer list to direct members of a block. Retain their drawing order. */
export function dxfFilterBlockLayers(doc: DxfDocument, block: DxfRecord, filter: DxfLayerFilter): DxfRecord[] {
  validRecord(doc, block)
  if (block.type !== 'BLOCK_RECORD' || filter.type !== 'LAYER_FILTER') throw new RangeError('Expected DXF block and layer filter')
  const owner = recordId(block), keys = new Set(filter.layers.map(name => name.toUpperCase()))
  return members(doc).filter(r => objectOwner(r) === owner && keys.has(layerOf(r)))
}

function memberLists(doc: DxfDocument, block: DxfRecord) {
  validRecord(doc, block)
  if (block.type !== 'BLOCK_RECORD') throw new RangeError('Expected DXF block table record')
  const id = recordId(block), layers = layerTable(doc)
  const result = new Map<string, { layer: string; references: string[] }>()
  const seen = new Set<string>()
  for (const r of members(doc)) {
    if (objectOwner(r) !== id) continue
    const key = layerOf(r), layer = layers.get(key), handle = recordId(r)
    if (!layer) throw new RangeError('Unknown DXF layer ' + key)
    if (seen.has(handle) || handle === '0') throw new SyntaxError('Invalid DXF layer member handle')
    seen.add(handle)
    let row = result.get(key)
    if (!row) {
      row = { layer: dxfValue(layer, 2) as string, references: [] }
      result.set(key, row)
    }
    row.references.push(handle)
  }
  return result
}

function newBuffers(groups: DxfGroup[], owner: string, handle: () => string, lists: ReturnType<typeof memberLists>) {
  const entries = []
  for (const { layer, references } of lists.values()) {
    const buffer = handle()
    entries.push({ layer, buffer, count: references.length })
    groups.push(tag(0, 'IDBUFFER'), tag(5, buffer), tag(330, owner), tag(100, 'AcDbIdBuffer'))
    for (const id of references) groups.push(tag(330, id))
  }
  return entries
}

/** Build a block index and all owned buffers in one drawing edit. */
export function appendDxfLayerIndex(doc: DxfDocument, block: DxfRecord, path: readonly string[], timestamp: number): string {
  const lists = memberLists(doc, block)
  const { id, edit, groups } = planNamedBody(doc, 'LAYER_INDEX', path, [], block)
  const buffers: DxfGroup[] = []
  const entries = newBuffers(buffers, id, edit.handle, lists)
  for (const g of dxfObjectFields({ type: 'LAYER_INDEX', timestamp, entries })) groups.push(g)
  for (const g of buffers) groups.push(g)
  const classes = new Map([['LAYER_INDEX', 1]])
  if (entries.length) classes.set('IDBUFFER', entries.length)
  edit.commitClasses(classes)
  return id
}

/** Refresh owned lists without renumbering buffers. Previously populated layers may become empty. */
export function refreshDxfLayerIndex(doc: DxfDocument, record: DxfRecord, timestamp: number): void {
  validRecord(doc, record)
  const data = dxfObjectData(record)
  if (data.type !== 'LAYER_INDEX') throw new RangeError('Expected DXF layer index')
  const handles = dxfHandles(doc), owner = recordId(record)
  let parent = objectOwner(record), directory = handles.get(parent)
  const visited = new Set<string>()
  while (directory?.type === 'DICTIONARY' || directory?.type === 'ACDBDICTIONARYWDFLT') {
    if (visited.has(parent)) throw new SyntaxError('Cyclic DXF layer index ownership')
    visited.add(parent)
    parent = objectOwner(directory)
    const next = handles.get(parent)
    if (next?.type === 'BLOCK_RECORD' && extensionId(next) !== recordId(directory)) throw new SyntaxError('Invalid DXF layer index dictionary')
    directory = next
  }
  if (directory?.type !== 'BLOCK_RECORD' || !visited.size) throw new SyntaxError('Missing DXF layer index block')
  const lists = memberLists(doc, directory), edit = drawingEdit(doc, dxfVersion(doc))
  const seen = new Set<string>()
  const entries = data.entries.map(row => {
    const key = row.layer.toUpperCase(), buffer = handles.get(objectId(row.buffer))
    if (seen.has(key) || !buffer || buffer.type !== 'IDBUFFER' || objectOwner(buffer) !== owner) throw new SyntaxError('Invalid DXF layer index entry')
    seen.add(key)
    const references = lists.get(key)?.references ?? []
    lists.delete(key)
    const groups = updatedObjectFields(buffer, dxfObjectFields(dxfObjectData(buffer)), dxfObjectFields({ type: 'IDBUFFER', references }))
    edit.inserts.push({ at: buffer.start, end: buffer.end, groups })
    return { ...row, count: references.length }
  })
  const groups: DxfGroup[] = []
  const added = newBuffers(groups, owner, edit.handle, lists)
  const index: DxfLayerIndex = { ...data, timestamp, entries: entries.concat(added) }
  const replacement = updatedObjectFields(record, dxfObjectFields(data), dxfObjectFields(index))
  edit.inserts.push({ at: record.start, end: record.end, groups: replacement })
  if (added.length) {
    const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
    if (!section) throw new SyntaxError('Missing DXF OBJECTS section')
    edit.inserts.push({ at: section.end, groups })
  }
  edit.commitClasses(added.length ? new Map([['IDBUFFER', added.length]]) : new Map())
}
