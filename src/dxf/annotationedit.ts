import { reactors } from './reactors.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfHandles, dxfDictionary } from './sections.js'
import { objectId, recordId, dictionaryKey, dxfObjectLinks, extensionId, objectOwner } from './namedobjects.js'
import { planNamedBody, registerData, validRecord } from './directories.js'
import { drawingEdit } from './drawing.js'
import { tag } from './fields.js'
import { dxfDimensionFields } from './dimensions.js'
import { dxfDimensionAssociation, dxfDimensionAssociationFields, dxfResolveDimensionAssociation, type DxfDimensionAssociation } from './dimassoc.js'
import { dxfLeaderStyleFields, dxfLeaderStyleDefinition, type DxfLeaderStyleDefinition } from './leaderstyles.js'
import { dxfMultiLeader } from './multileader.js'
import { replaceGraphics } from './proxygraphics.js'

type Index = ReadonlyMap<string, DxfRecord>

function required(index: Index, id: string, ...types: string[]) {
  const row = index.get(objectId(id))
  if (!row || types.length && !types.includes(row.type)) throw new RangeError('Missing or incompatible DXF reference ' + id)
  return row
}

function resolveGeometry(a: DxfDimensionAssociation, index: Index) {
  const ids = new Set<string>()
  for (const p of a.points) {
    for (const path of [p.target.path, p.intersection?.path ?? []]) {
      for (const handle of path) {
        const row = required(index, handle)
        if (!row.groups.some(g => g.code === 100 && g.value === 'AcDbEntity') || recordId(row) === objectId(a.dimension)) throw new RangeError('Invalid DXF association geometry ' + handle)
        ids.add(recordId(row))
      }
    }
  }
  return ids
}

function subclassStart(r: DxfRecord, name: string) {
  const i = r.groups.findIndex(g => g.code === 100 && g.value === name)
  if (i < 0) throw new SyntaxError('Missing DXF subclass ' + name)
  return i
}
function updatedBody(r: DxfRecord, name: string, fields: DxfGroup[], includeData = false) {
  const start = subclassStart(r, name)
  const out = r.groups.slice(0, start)
  for (const g of fields) out.push(g)
  for (let i = start; i < r.groups.length; i++) {
    const g = r.groups[i]!
    if (g.code === 1001 && !includeData) return out.concat(r.groups.slice(i))
    if (g.code === 999) out.push(g)
  }
  return out
}

export function appendDxfDimensionAssociation(doc: DxfDocument, a: DxfDimensionAssociation): string {
  const fields = dxfDimensionAssociationFields(a)
  const index = dxfHandles(doc)
  const owner = required(index, a.dimension, 'DIMENSION', 'ARC_DIMENSION', 'LARGE_RADIAL_DIMENSION')
  const geometry = resolveGeometry(a, index)
  const { id, edit } = planNamedBody(doc, 'DIMASSOC', ['ACAD_DIMASSOC'], fields, owner)
  reactors(edit, owner, id, true)
  for (const key of geometry) reactors(edit, index.get(key)!, id, true)
  edit.commit('DIMASSOC', false)
  return id
}

export function dxfDimensionAssociationRecord(dimension: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord | undefined {
  const id = extensionId(dimension)
  if (!id) return
  const dict = required(index, id, 'DICTIONARY')
  const handle = dxfDictionary(dict).get('ACAD_DIMASSOC')
  if (!handle) return
  const assoc = required(index, handle, 'DIMASSOC')
  if (objectOwner(dict) !== recordId(dimension) || objectOwner(assoc) !== id ||
    objectId(dxfDimensionAssociation(assoc).dimension) !== recordId(dimension)) throw new SyntaxError('Mismatched DXF dimension reference')
  return assoc
}

export function setDxfDimensionAssociation(doc: DxfDocument, r: DxfRecord, a: DxfDimensionAssociation): void {
  validRecord(doc, r)
  const old = dxfDimensionAssociation(r), id = recordId(r)
  if (objectId(old.dimension) !== objectId(a.dimension)) throw new RangeError('Cannot move a DXF dimension association')
  const fields = dxfDimensionAssociationFields(a)
  const index = dxfHandles(doc), owner = required(index, a.dimension)
  if (dxfDimensionAssociationRecord(owner, index)?.start !== r.start) throw new SyntaxError('Unlinked DXF dimension association')
  const before = resolveGeometry(old, index), after = resolveGeometry(a, index)
  const edit = drawingEdit(doc, dxfVersion(doc))
  for (const key of before) if (!after.has(key)) reactors(edit, index.get(key)!, id, false)
  for (const key of after) if (!before.has(key)) reactors(edit, index.get(key)!, id, true)
  edit.inserts.push({ at: r.start, end: r.end, groups: updatedBody(r, 'AcDbDimAssoc', fields) })
  edit.commitClasses(new Map())
}

/** Refresh the measured geometry without silently leaving an old picture block. */
export function refreshDxfDimension(doc: DxfDocument, association: DxfRecord): number {
  validRecord(doc, association)
  const index = dxfHandles(doc)
  const { dimension, updated, measurement } = dxfResolveDimensionAssociation(doc, association, index)
  if (dxfDimensionAssociationRecord(dimension, index)?.start !== association.start) throw new SyntaxError('Unlinked DXF dimension association')
  if (updated.block) throw new RangeError('Refresh the DXF dimension picture separately')
  updated.storedMeasurement = measurement
  const body = updatedBody(dimension, 'AcDbDimension', dxfDimensionFields(updated, dxfVersion(doc)))
  const groups = body.some(g => g.code === 310) ? replaceGraphics({ ...dimension, groups: body }, null) : body
  replaceDxfRecord(doc, dimension, groups)
  return measurement
}

function checkStyle(s: DxfLeaderStyleDefinition, index: Index) {
  required(index, s.textStyle, 'STYLE')
  if (s.lineTypeHandle && objectId(s.lineTypeHandle) !== '0') required(index, s.lineTypeHandle, 'LTYPE')
  for (const id of [s.arrowHandle, s.blockHandle]) if (id && objectId(id) !== '0') required(index, id, 'BLOCK_RECORD')
}

export function appendDxfLeaderStyle(doc: DxfDocument, name: string, s: DxfLeaderStyleDefinition): string {
  dictionaryKey(name)
  checkStyle(s, dxfHandles(doc))
  const { id, edit } = planNamedBody(doc, 'MLEADERSTYLE', ['ACAD_MLEADERSTYLE', name], dxfLeaderStyleFields(s))
  registerData(doc, edit, s)
  edit.commit('MLEADERSTYLE', false)
  return id
}

export function setDxfLeaderStyle(doc: DxfDocument, r: DxfRecord, s: DxfLeaderStyleDefinition): void {
  validRecord(doc, r)
  const old = dxfLeaderStyleDefinition(r)
  const next = { ...s, xdata: s.xdata ?? old.xdata }
  checkStyle(next, dxfHandles(doc))
  const groups = updatedBody(r, 'AcDbMLeaderStyle', dxfLeaderStyleFields(next), true)
  const edit = drawingEdit(doc, dxfVersion(doc))
  registerData(doc, edit, next)
  edit.inserts.push({ at: r.start, end: r.end, groups })
  edit.commitClasses(new Map())
}

/** Change the entity style reference, leaving its explicit overrides and context intact. */
export function setDxfLeaderStyleReference(doc: DxfDocument, leader: DxfRecord, style: DxfRecord): void {
  validRecord(doc, leader)
  validRecord(doc, style)
  if (style.type !== 'MLEADERSTYLE') throw new RangeError('Expected DXF MLEADERSTYLE')
  const multi = dxfMultiLeader(leader)
  const index = dxfHandles(doc), next = recordId(style), id = recordId(leader)
  const old = multi.properties.style
  const edit = drawingEdit(doc, dxfVersion(doc))
  if (old && objectId(old) !== next && objectId(old) !== '0') {
    const previous = required(index, old, 'MLEADERSTYLE')
    if (dxfObjectLinks(previous).reactors.includes(id)) reactors(edit, previous, id, false)
  }
  reactors(edit, style, id, true)
  const groups = leader.groups.slice()
  const end = groups.findIndex(g => g.code === 301 && g.value === '}')
  if (end < 0) throw new SyntaxError('Missing DXF leader context end')
  let at = end + 1
  while (groups[at]?.code === 999) at++
  groups.splice(at, old === undefined ? 0 : 1, tag(340, next))
  const clean = groups.some(g => g.code === 310) ? replaceGraphics({ ...leader, groups }, null) : groups
  edit.inserts.push({ at: leader.start, end: leader.end, groups: clean })
  edit.commitClasses(new Map())
}
