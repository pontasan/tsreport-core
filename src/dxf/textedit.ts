import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfSections, dxfVersion, dxfValue, type DxfRecord } from './document.js'
import type { DxfContainer, DxfSequence } from './sections.js'
import { dxfTextEntity, textFields, textBody, type DxfTextEntity } from './textentities.js'
import { dxfOcsTransform, dxfTransformPoint, type DxfTransform } from './coordinates.js'
import { replaceGraphics } from './proxygraphics.js'
import type { DxfPoint } from './entities.js'

export interface DxfTextEdit {
  record: DxfRecord
  entity: DxfTextEntity
}
export interface DxfAttributeBinding {
  tag: string
  definition?: DxfRecord
  attribute?: DxfRecord
  status: 'assigned' | 'constant' | 'missing' | 'unmatched'
}

/** Match instances to definitions in occurrence order, leaving duplicate tags distinct. */
export function dxfAttributeBindings(block: DxfContainer, seq: DxfSequence): DxfAttributeBinding[] {
  if (seq.header.type !== 'INSERT' || String(dxfValue(seq.header, 2)).toUpperCase() !== block.name.toUpperCase()) throw new RangeError('Mismatched DXF attribute block')
  const result: DxfAttributeBinding[] = []
  const pending = new Map<string, DxfAttributeBinding[]>()
  for (const definition of block.records) {
    if (definition.type !== 'ATTDEF') continue
    const a = dxfTextEntity(definition)
    if (a.type !== 'ATTDEF') throw new SyntaxError('Expected attribute definition')
    const row: DxfAttributeBinding = { tag: a.tag, definition, status: (a.flags ?? 0) & 2 ? 'constant' : 'missing' }
    result.push(row)
    if (row.status === 'constant') continue
    const key = a.tag.toUpperCase()
    const list = pending.get(key)
    if (list) list.push(row)
    else pending.set(key, [row])
  }
  for (const list of pending.values()) list.reverse()
  for (const attribute of seq.children) {
    const a = dxfTextEntity(attribute)
    if (a.type !== 'ATTRIB') throw new SyntaxError('Expected attribute instance')
    const row = pending.get(a.tag.toUpperCase())?.pop()
    if (row) {
      row.attribute = attribute
      row.status = 'assigned'
    } else result.push({ attribute, tag: a.tag, status: 'unmatched' })
  }
  return result
}

/** Alignment reference in world coordinates. Aligned and fit use both endpoints. */
export function dxfTextAnchors(e: DxfTextEntity, m?: DxfTransform): [number, number, number][] {
  if (e.type === 'MTEXT') return [m ? dxfTransformPoint(m, e.position) : [e.position[0], e.position[1], e.position[2] ?? 0]]
  const points: DxfPoint[] = []
  if (!e.horizontal && !e.vertical || e.horizontal === 3 || e.horizontal === 5) points.push(e.position)
  if (e.horizontal || e.vertical) {
    if (!e.alignment) throw new RangeError('Missing DXF alignment point')
    points.push(e.alignment)
  }
  const basis = dxfOcsTransform(e.extrusion ?? [0, 0, 1])
  return points.map(p => {
    const world = dxfTransformPoint(basis, p)
    return m ? dxfTransformPoint(m, world) : world
  })
}

function changedFields(r: DxfRecord, e: DxfTextEntity, version: string) {
  const positions: number[] = []
  const { marked } = textBody(r, positions)
  const source = dxfTextEntity(r)
  const target = marked ? (version && version >= 'AC1012' ? version : 'AC1032') : 'AC1009'
  const old = textFields(source, target, false), next = textFields(e, target, false)
  if (old.length === next.length && old.every((v, i) => v.code === next[i]!.code && v.value === next[i]!.value)) return r.groups
  // Keep the original version marker convention during an edit.
  const fields = textFields(e, target, true)
  if ((e.type === 'ATTRIB' || e.type === 'ATTDEF') && e.attributeVersion === undefined && target >= 'AC1024') {
    const j = fields.findIndex(g => g.code === 280)
    if (j >= 0) fields.splice(j, 1)
  }
  const groups: DxfGroup[] = []
  let k = 0
  for (let i = 0; i < r.groups.length; i++) {
    if (i !== positions[k]) groups.push(r.groups[i]!)
    else {
      if (k === 0) for (const field of fields) groups.push(field)
      k++
    }
  }
  if (marked && groups.some(g => g.code === 310) && groups.some(g => g.code === 100 && g.value === 'AcDbEntity')) return replaceGraphics({ ...r, groups }, null)
  return groups
}

/** Replace text properties in a single record snapshot. Does not rewrite linked owners. */
export function setDxfTextEntities(doc: DxfDocument, edits: readonly DxfTextEdit[]): void {
  if (!edits.length) return
  const version = dxfVersion(doc), out: DxfGroup[] = []
  let at = 0
  for (const { record: r, entity: e } of [...edits].sort((a, b) => a.record.start - b.record.start)) {
    if (r.type !== e.type || r.start < at || r.groups[0]?.code !== 0 || String(r.groups[0].value).trim().toUpperCase() !== r.type ||
      doc.groups[r.end]?.code !== 0 || r.end - r.start !== r.groups.length || r.groups.some((g, i) => doc.groups[r.start + i] !== g)) throw new RangeError('Mismatched or stale DXF text record')
    const updated = changedFields(r, e, version)
    while (at < r.start) out.push(doc.groups[at++]!)
    for (const g of updated) out.push(g)
    at = r.end
  }
  while (at < doc.groups.length) out.push(doc.groups[at++]!)
  dxfSections({ ...doc, groups: out })
  doc.groups = out
}
