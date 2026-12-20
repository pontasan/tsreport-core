import { dxfHandles } from './sections.js'
import type { DxfDocument } from './groups.js'
import { dxfRecords, dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import { objectId, recordId, objectOwner, dxfObjectLinks } from './namedobjects.js'
import { validRecord, removeLeaf } from './directories.js'
import { drawingEdit } from './drawing.js'
import { updatedObjectFields } from './objects.js'
import { reactors } from './reactors.js'
import { replaceGraphics } from './proxygraphics.js'
import { tag } from './fields.js'
import { dxfRaster, dxfUnderlay, dxfImageReactor, dxfExternalDefinition, dxfExternalDefinitionFields } from './attachments.js'
import { dxfCoordinationModel, dxfCoordinationModelFields, type DxfCoordinationModel } from './coordination.js'
import { readDefinitions, lookup, definitionType, addDefinitionLink, type DxfNamedDefinition } from './references.js'

function placement(r: DxfRecord) {
  if (r.type === 'COORDINATION MODEL') return dxfCoordinationModel(r)
  if (r.type === 'IMAGE') return dxfRaster(r)
  return dxfUnderlay(r)
}

function clearCache(r: DxfRecord, groups = r.groups) {
  return { at: r.start, end: r.end, groups: replaceGraphics({ ...r, groups }, null) }
}

/** Change placement data without implicitly moving the reference to a different definition. */
export function setDxfCoordinationModel(doc: DxfDocument, r: DxfRecord, model: DxfCoordinationModel): void {
  validRecord(doc, r)
  const prev = dxfCoordinationModel(r)
  const id = objectId(prev.definitionHandle!)
  if (model.definitionHandle !== undefined && objectId(model.definitionHandle) !== id) throw new RangeError('Use rebindDxfAttachment to change the definition')
  if (model.definitionKey !== undefined) {
    const target = readDefinitions(doc).byKey.get(lookup(definitionType(prev), model.definitionKey))
    if (!target || recordId(target.record) !== id) throw new RangeError('Mismatched DXF coordination model key')
  }
  const fields = dxfCoordinationModelFields({ ...model, definitionHandle: prev.definitionHandle })
  const groups = updatedObjectFields(r, dxfCoordinationModelFields(prev), fields)
  const edit = drawingEdit(doc, dxfVersion(doc))
  edit.inserts.push(clearCache(r, groups))
  edit.commitClasses(new Map())
}

function pointer(r: DxfRecord) {
  const marker = r.type === 'IMAGE' ? 'AcDbRasterImage' : r.type === 'COORDINATION MODEL' ? 'AcDbNavisworksModel' : 'AcDbUnderlayReference'
  const start = r.groups.findIndex(g => g.code === 100 && g.value === marker)
  if (start < 0) throw new SyntaxError('Missing DXF attachment subclass')
  let pos = -1, depth = 0
  for (let j = start + 1; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 100 || g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
    } else if (!depth && g.code === 340) {
      if (pos >= 0) throw new SyntaxError('Duplicate DXF attachment pointer')
      pos = j
    }
  }
  if (depth || pos < 0) throw new SyntaxError('Invalid DXF attachment pointer')
  return pos
}

/** Replace the definition link, retaining entity identity, clipping and placement. */
export function rebindDxfAttachment(doc: DxfDocument, r: DxfRecord, key: string | readonly string[]): void {
  validRecord(doc, r)
  const ref = placement(r), type = definitionType(ref), index = readDefinitions(doc)
  const source = index.definitions.get(objectId(ref.definitionHandle!)), target = index.byKey.get(lookup(type, key))
  if (!target) throw new RangeError('Unknown DXF attachment definition')
  if (!source || source.record.type !== type || objectOwner(source.record) !== source.owner || objectOwner(target.record) !== target.owner) throw new SyntaxError('Invalid DXF attachment source or owner')
  if (source === target) return
  const edit = drawingEdit(doc, dxfVersion(doc)), id = recordId(r)
  const groups = r.groups.slice()
  groups[pointer(r)] = tag(340, recordId(target.record))
  edit.inserts.push(clearCache(r, groups))
  let link = id
  if (ref.type === 'IMAGE') {
    link = objectId(ref.reactorHandle!)
    const reactor = index.byId.get(link)
    if (!reactor || reactor.type !== 'IMAGEDEF_REACTOR' || objectOwner(reactor) !== id || objectId(dxfImageReactor(reactor).imageHandle) !== id || !source.links.has(link)) {
      throw new SyntaxError('Invalid DXF image reactor')
    }
  }
  if (source.links.has(link)) reactors(edit, source.record, link, false)
  if (ref.type !== 'COORDINATION MODEL' || source.links.has(link)) {
    addDefinitionLink(edit.inserts, target, link)
  }
  edit.commitClasses(new Map())
}

/** Keep the dictionary entry and handle. Invalidate cached graphics for all direct users. */
export function setDxfExternalDefinition(doc: DxfDocument, r: DxfRecord, definition: DxfNamedDefinition['definition']): void {
  validRecord(doc, r)
  if (r.type !== definition.type) throw new RangeError('Mismatched DXF attachment definition type')
  const before = dxfExternalDefinitionFields(dxfExternalDefinition(r)), after = dxfExternalDefinitionFields(definition)
  const groups = updatedObjectFields(r, before, after)
  const edit = drawingEdit(doc, dxfVersion(doc)), id = recordId(r)
  edit.inserts.push({ at: r.start, end: r.end, groups })
  for (const section of ['ENTITIES', 'BLOCKS']) {
    for (const entity of dxfRecords(doc, section)) {
      if (!['IMAGE', 'PDFUNDERLAY', 'DGNUNDERLAY', 'DWFUNDERLAY', 'COORDINATION MODEL'].includes(entity.type)) continue
      if (!entity.groups.some(g => g.code === 340 && typeof g.value === 'string' && objectId(g.value) === id)) continue
      const ref = placement(entity)
      if (objectId(ref.definitionHandle!) === id && definitionType(ref) === r.type) edit.inserts.push(clearCache(entity))
    }
  }
  edit.commitClasses(new Map())
}

/** Remove one unused registered definition. Leave parent dictionaries intact. */
export function removeDxfDefinition(doc: DxfDocument, r: DxfRecord): void {
  validRecord(doc, r)
  const source = readDefinitions(doc).definitions.get(recordId(r))
  if (!source || source.record.start !== r.start || objectOwner(r) !== source.owner) throw new RangeError('Unregistered DXF attachment definition')
  if (dxfObjectLinks(r).reactors.some(id => id !== source.owner)) throw new RangeError('DXF definition is still referenced')
  removeLeaf(doc, r)
}

/** Remove only missing reactor IDs from a registered image definition, never a live reference. */
export function removeDxfDanglingImageReactors(doc: DxfDocument, r: DxfRecord): string[] {
  validRecord(doc, r)
  const source = readDefinitions(doc).definitions.get(recordId(r))
  if (r.type !== 'IMAGEDEF' || !source || source.record.start !== r.start || source.owner !== objectOwner(r)) {
    throw new RangeError('Expected a registered DXF image definition')
  }
  const handles = dxfHandles(doc)
  const missing = new Set([...source.links].filter(id => id !== source.owner && !handles.has(id)))
  if (!missing.size) return []
  const start = r.groups.findIndex(g => g.code === 102 && g.value === '{ACAD_REACTORS')
  const end = r.groups.findIndex((g, i) => i > start && g.code === 102)
  if (start < 0 || end < 0 || r.groups[end]!.value !== '}') throw new SyntaxError('Invalid DXF image reactor list')
  const keep = r.groups.slice(start + 1, end).filter(g => g.code !== 330 || !missing.has(objectId(String(g.value))))
  const middle = keep.some(g => g.code !== 999) ? [r.groups[start]!, ...keep, r.groups[end]!] : keep
  replaceDxfRecord(doc, r, r.groups.slice(0, start).concat(middle, r.groups.slice(end + 1)))
  return [...missing]
}
