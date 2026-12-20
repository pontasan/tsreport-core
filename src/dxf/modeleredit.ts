import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfSections, dxfVersion, dxfValue, type DxfRecord } from './document.js'
import { dxfBinaryGroups, dxfHandles } from './sections.js'
import { tag, whole } from './fields.js'
import { recordId, objectId } from './namedobjects.js'
import { drawingEdit, planEntity } from './drawing.js'
import { validRecord, registerData } from './directories.js'
import { updatedObjectFields } from './objects.js'
import { replaceGraphics } from './proxygraphics.js'
import { dxfModeler, dxfModelerFields, dxfModelerPayload, dataPayloadGroups, type DxfModeler } from './modeler.js'
import { dxfSurface, dxfSurfaceFields, isSurface, type DxfSurface } from './surfaces.js'
import type { DxfEntity } from './entities.js'

type Edit = ReturnType<typeof drawingEdit>

const attributes = [
  ['TreatedAsObjectDataSchema', 'AcDbDs::TreatedAsObjectData'],
  ['LegacySchema', 'AcDbDs::Legacy'],
  ['IndexedPropertySchema', 'AcDs:Indexable'],
  ['HandleAttributeSchema', 'AcDbDs::HandleAttribute']
] as const
function binarySchema(id: number, asm: boolean, refs: readonly number[]) {
  const groups = [tag(0, 'ACDSSCHEMA'), tag(90, id), tag(1, asm ? 'AcDb3DSolid_ASM_Data' : 'AcDb_Thumbnail_Schema'),
  tag(2, 'AcDbDs::ID'), tag(280, 10), tag(91, 8), tag(2, asm ? 'ASM_Data' : 'Thumbnail_Data'), tag(280, 15), tag(91, 0)]
  for (const [i, attr] of attributes.entries()) {
    groups.push(tag(101, 'ACDSRECORD'), i < 2 ? tag(95, id) : tag(1, 'AcDbDs::ID'), tag(90, refs[i]!), tag(2, attr[1]),
      tag(280, i === 3 ? 7 : 1), i === 3 ? tag(282, 1) : tag(291, true))
  }
  return groups
}
function newSchemas() {
  const refs = [2, 3, 4, 5]
  const out = [tag(0, 'SECTION'), tag(2, 'ACDSDATA'), tag(70, 2), tag(71, 8), ...binarySchema(0, false, refs), ...binarySchema(1, true, refs)]
  for (const [i, attr] of attributes.entries()) {
    out.push(tag(0, 'ACDSSCHEMA'), tag(90, refs[i]!), tag(1, 'AcDbDs::' + attr[0]), tag(2, attr[1]), tag(280, i === 3 ? 7 : 1), tag(91, i === 3 ? 1 : 0))
    if (i === 3) out.push(tag(284, 1))
  }
  return out
}

/** Existing schemas are addressed by ID, never by their position. */
function asmSchema(doc: DxfDocument, edit: Edit) {
  const rows = dxfRecords(doc, 'ACDSDATA')
  const ids = new Map<string, number>(), used = new Set<number>()
  for (const r of rows) {
    if (r.type !== 'ACDSSCHEMA') continue
    const name = dxfValue(r, 1), id = dxfValue(r, 90)
    if (typeof name !== 'string' || typeof id !== 'number' || used.has(id) || ids.has(name)) throw new SyntaxError('Invalid or duplicate DXF data schema')
    ids.set(name, whole(id, 0, 0x7fffffff))
    used.add(id)
    if (name === 'AcDb3DSolid_ASM_Data' && (dxfValue(r, 2) !== 'AcDbDs::ID' || dxfValue(r, 280) !== 10 || dxfValue(r, 2, 1) !== 'ASM_Data' || dxfValue(r, 280, 1) !== 15))
      throw new SyntaxError('Invalid DXF modeler schema')
  }
  const existing = ids.get('AcDb3DSolid_ASM_Data')
  if (existing !== undefined) return existing
  const refs = attributes.map(([name]) => {
    const id = ids.get('AcDbDs::' + name)
    if (id === undefined) throw new SyntaxError('Missing DXF attribute schema ' + name)
    return id
  })
  const last = rows.filter(r => r.type === 'ACDSSCHEMA').pop()!
  for (const r of rows) if (r.type === 'ACDSRECORD') {
    const id = dxfValue(r, 90)
    if (typeof id === 'number') used.add(id)
  }
  let id = 0
  while (used.has(id)) id++
  edit.inserts.push({ at: last.end, groups: binarySchema(id, true, refs) })
  return id
}
function newPayload(doc: DxfDocument, edit: Edit, id: string, bytes: Uint8Array) {
  const sections = dxfSections(doc).filter(s => s.name === 'ACDSDATA')
  if (sections.length > 1) throw new SyntaxError('Multiple DXF data sections')
  const section = sections[0]
  const schema = section ? asmSchema(doc, edit) : 1
  const groups = section ? [] : newSchemas()
  groups.push(tag(0, 'ACDSRECORD'), tag(90, schema), tag(2, 'AcDbDs::ID'), tag(280, 10), tag(320, id), tag(2, 'ASM_Data'),
    tag(280, 15), tag(94, whole(bytes.length, 1, 0x7fffffff)))
  for (const chunk of dxfBinaryGroups(bytes)) groups.push(chunk)
  if (!section) groups.push(tag(0, 'ENDSEC'))
  const at = section?.end ?? doc.groups.findIndex(g => g.code === 0 && g.value === 'EOF')
  if (at < 0) throw new SyntaxError('Missing DXF end marker')
  edit.inserts.push({ at, groups })
}

function linkedVersion(doc: DxfDocument) {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1027') throw new RangeError('Linked DXF geometry requires AC1027')
  return version
}

/** The caller supplies the matching encoded modeler payload, not an entire data section. */
export function appendDxfLinkedModeler(doc: DxfDocument, value: (DxfModeler | DxfSurface) & { storage: 'linked' }, bytes: Uint8Array,
  appearance: Pick<DxfEntity, 'layer' | 'lineType' | 'color' | 'trueColor' | 'lineWeight' | 'material' | 'entityVisualStyle'> = {},
  space: 'model' | 'paper' | { layout: string } = 'model'): string {
  const version = linkedVersion(doc)
  if (value.storage !== 'linked' || typeof value.uid !== 'string' || typeof value.hasUid !== 'boolean' || !(bytes instanceof Uint8Array) || !bytes.length)
    throw new RangeError('Expected linked DXF geometry and binary data')
  let fields: DxfGroup[]
  if ('uIsolines' in value) fields = dxfSurfaceFields(value)
  else {
    if (value.type !== '3DSOLID' && value.type !== 'BODY' && value.type !== 'REGION') throw new RangeError('Expected DXF modeler class')
    if (value.history !== undefined && objectId(value.history) !== '0' && dxfHandles(doc).get(objectId(value.history))?.type !== 'ACSH_HISTORY_CLASS')
      throw new RangeError('Missing DXF solid history')
    fields = dxfModelerFields(value)
  }
  const edit = drawingEdit(doc, version)
  const { layer, lineType, color, trueColor, lineWeight, material, entityVisualStyle } = appearance
  const { first } = planEntity(doc, { type: 'CUSTOM', name: value.type, fields, layer, lineType, color, trueColor, lineWeight, material, entityVisualStyle }, version, edit, space)
  newPayload(doc, edit, first, bytes)
  edit.commit(value.type, true)
  return first
}

function modelerChange(doc: DxfDocument, edit: Edit, r: DxfRecord, bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) throw new RangeError('Missing DXF modeler data')
  const previous = dxfModelerPayload(doc, r)
  if (previous) {
    const { record } = previous
    edit.inserts.push({ at: record.start, end: record.end, groups: dataPayloadGroups(record, bytes) })
  } else newPayload(doc, edit, recordId(r), bytes)
}

/** Bind a missing payload or replace an existing payload, preserving the other attributes. */
export function setDxfModelerPayload(doc: DxfDocument, r: DxfRecord, bytes: Uint8Array): void {
  validRecord(doc, r)
  const version = linkedVersion(doc)
  if (isSurface(r.type)) dxfSurface(r)
  else dxfModeler(r)
  const edit = drawingEdit(doc, version)
  modelerChange(doc, edit, r, bytes)
  edit.inserts.push({ at: r.start, end: r.end, groups: replaceGraphics(r, null) })
  edit.commitClasses(new Map())
}

export function setDxfSurface(doc: DxfDocument, r: DxfRecord, value: DxfSurface, bytes?: Uint8Array): void {
  validRecord(doc, r)
  const old = dxfSurface(r)
  if (value.type !== r.type || old.storage !== value.storage) throw new RangeError('Incompatible DXF surface replacement')
  const edit = drawingEdit(doc, dxfVersion(doc))
  if (bytes !== undefined) {
    linkedVersion(doc)
    modelerChange(doc, edit, r, bytes)
  }
  const start = r.groups.findIndex(g => g.code === 100 && g.value === 'AcDbModelerGeometry')
  const before = dxfSurfaceFields(old), after = dxfSurfaceFields({ ...value, xdata: value.xdata ?? old.xdata })
  if (r.groups.slice(start).filter(g => g.code !== 999).length !== before.length) throw new SyntaxError('Unexpected DXF surface extension')
  const groups = updatedObjectFields(r, before, after)
  edit.inserts.push({ at: r.start, end: r.end, groups: replaceGraphics({ ...r, groups }, null) })
  registerData(doc, edit, value)
  edit.commitClasses(new Map())
}
