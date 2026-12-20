import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, dxfVersion, type DxfRecord } from './document.js'
import { dxfBlocks, dxfDictionary, dxfHandles } from './sections.js'
import { objectId, objectOwner, recordId, extensionId, dxfObjectLinks, dxfNamedObject } from './namedobjects.js'
import { dxfFieldTextChecksum } from './fieldlinks.js'
import { dxfPoint, dxfText, mtext, emitEntity } from './entities.js'
import { drawingEdit } from './drawing.js'
import { AppendAttachments } from './references.js'
import { positive, tag, whole } from './fields.js'
import { dxfTableFields, chunks, type DxfTableCell } from './tables.js'
import { dxfDataTable, dxfDataTableFields, dxfTableStyle, type DxfDataTable } from './tabular.js'
import { cellLayout, dxfLinkedTable, tableLayout } from './tableblocks.js'
import { dxfTableContent, dxfTableContentFields, dxfTableGeometryData, dxfTableGeometryFields, type DxfTableContent, type DxfTableGeometryData, type DxfLinkedCell, type DxfCellGeometry } from './tablecontent.js'
import { replaceGraphics } from './proxygraphics.js'

export interface DxfTableLinks {
  carrier?: DxfRecord
  content?: DxfRecord
  geometry?: DxfRecord
  legacy?: DxfRecord
}
export interface DxfTableTextEdit {
  row: number
  column: number
  text: string
  /** Measured width and height in drawing units for the optional geometry cache. */
  size?: readonly [number, number]
}

type Index = Map<string, DxfRecord>
type Edit = ReturnType<typeof drawingEdit>
type Table = ReturnType<typeof dxfLinkedTable>
type Layout = ReturnType<typeof cellLayout>

function linked(index: Index, handle: string, owner: string, types: string[]) {
  const r = index.get(objectId(handle))
  if (!r || !types.includes(r.type) || objectOwner(r) !== owner) throw new SyntaxError('Unresolved DXF table link ' + handle)
  return r
}
function relations(index: Index, r: DxfRecord): DxfTableLinks {
  if (r.type !== 'ACAD_TABLE') throw new RangeError('Expected DXF ACAD_TABLE')
  const ext = extensionId(r)
  if (!ext) return {}
  const dict = linked(index, ext, recordId(r), ['DICTIONARY'])
  const key = dxfDictionary(dict).get('ACAD_XREC_ROUNDTRIP')
  if (!key) return {}
  const carrier = linked(index, key, ext, ['XRECORD'])
  const id = recordId(carrier), result: DxfTableLinks = { carrier }
  let section = ''
  for (const g of carrier.groups) {
    if (g.code === 102) section = String(g.value)
    if (g.code === 1001) break
    if (g.code === 360 && section === 'ACAD_ROUNDTRIP_2008_TABLE_ENTITY') {
      if (result.content) throw new SyntaxError('Duplicate DXF table content')
      result.content = linked(index, String(g.value), id, ['TABLECONTENT'])
    }
    if (g.code === 361 && section === 'ACAD_ROUNDTRIP_2008_TABLE_ENTITY') {
      if (result.geometry) throw new SyntaxError('Duplicate DXF table geometry')
      result.geometry = linked(index, String(g.value), id, ['TABLEGEOMETRY'])
    }
    if (g.code === 360 && section === 'ACAD_ROUNDTRIP_PRE2007_TABLECELL') {
      if (result.legacy) throw new SyntaxError('Duplicate DXF legacy table')
      result.legacy = linked(index, String(g.value), id, ['DATATABLE', 'ACDBDATATABLE'])
    }
  }
  return result
}
export function dxfTableLinks(doc: DxfDocument, r: DxfRecord): DxfTableLinks {
  return relations(dxfHandles(doc), r)
}
function schedule(edit: Edit, r: DxfRecord, groups: DxfGroup[]) {
  edit.inserts.push({ at: r.start, end: r.end, groups })
}

function replaceBody(edit: Edit, r: DxfRecord, marker: string, fields: DxfGroup[]) {
  const start = r.groups.findIndex(g => g.code === 100 && g.value === marker)
  if (start < 0) throw new SyntaxError('Missing DXF subclass ' + marker)
  const stop = r.groups.findIndex(g => g.code === 1001)
  const end = stop < 0 ? r.groups.length : stop
  const comments = r.groups.slice(start, end).filter(g => g.code === 999)
  schedule(edit, r, r.groups.slice(0, start).concat(fields, comments, r.groups.slice(end)))
}

const checksumKey = 'ACAD_ROUNDTRIP_2008_CELL_CHECKSUM'

function updateContent(cell: DxfLinkedCell, old: string, text: string, modern: boolean): DxfLinkedCell {
  if (cell.link || ((cell.state ?? 0) & 7)) throw new RangeError('Locked or linked DXF cell')
  const item = cell.items[0]
  if (cell.items.length > 1 || item && (item.kind !== 'value' || item.attributes?.length)) throw new RangeError('Expected one DXF cell literal')
  const prev = item?.value
  if (prev && prev.code !== 1 && prev.code !== undefined) throw new RangeError('Non-text DXF cell value')
  if ((prev?.code === 1 ? prev.value : '') !== old) throw new SyntaxError('Inconsistent DXF linked cell text')
  const properties = cell.properties?.map(p => {
    if (p.key !== checksumKey) return p
    if (p.value.code !== 140 || p.value.value !== dxfFieldTextChecksum(old)) throw new SyntaxError('DXF cell checksum mismatch')
    return { key: p.key, value: { ...p.value, value: dxfFieldTextChecksum(text) } }
  })
  const extended = modern ? { flags: ((prev?.extended?.flags ?? 2) & ~1), unitType: prev?.extended?.unitType ?? 0, format: prev?.extended?.format ?? '', display: text } : undefined
  return { ...cell, properties, items: [{ kind: 'value', format: item?.format, value: { code: 1, dataType: 4, value: text, extended } }] }
}

function updateGeometry(c: DxfCellGeometry, layout: Layout, change: DxfTableTextEdit): DxfCellGeometry {
  if (!change.size || !change.text) return { flags: 0, width: 0, height: 0, items: [], handle: c.handle }
  const width = positive(change.size[0]), height = positive(change.size[1])
  const x = layout.px - layout.x1, y = layout.py - layout.top
  const left = x - width * layout.h / 2, top = y + height * layout.v / 2
  const marginX = (layout.x2 - layout.x1 - layout.label.width) / 2
  const old = c.items[0]
  const extraY = old && c.height >= old.height ? c.height - old.height : 2 * layout.verticalMargin
  return {
    flags: c.flags || 3, width: width + 2 * marginX, height: height + extraY, handle: c.handle,
    items: [{ topLeft: [left, top, 0], anchor: [x, y, 0], width, height, contentWidth: width, contentHeight: height, flags: old?.flags ?? 0 }]
  }
}

function updateLegacy(edit: Edit, index: Index, r: DxfRecord, data: DxfDataTable, t: Table, changes: Map<number, DxfTableTextEdit>, version: string) {
  const hashes = data.columns[0], refs = data.columns[3]
  if (hashes?.code !== 40 || refs?.code !== 360 || refs.values.length !== t.cells.length) throw new SyntaxError('Invalid DXF legacy cell map')
  const values = hashes.values.slice()
  for (const [i, { text }] of changes) {
    const old = t.cells[i]!.text ?? ''
    if (values[i] !== dxfFieldTextChecksum(old)) throw new SyntaxError('DXF legacy cell checksum mismatch')
    const rec = linked(index, refs.values[i]!, recordId(r), ['XRECORD'])
    const raw = dxfNamedObject(rec, version).data
    if (raw.type !== 'XRECORD') throw new SyntaxError('Expected DXF legacy cell')
    const g = raw.groups
    let pos = 0
    function take(code: number) {
      const item = g[pos++]
      if (item?.code !== code) throw new SyntaxError('Unexpected DXF legacy cell group')
      return item.value
    }
    const flags = Number(take(93)), type = Number(take(90))
    let literal = '', display = ''
    if (type === 4) {
      while (g[pos]?.code === 2) literal += String(take(2))
      literal += String(take(1))
    } else if (type !== 0 && type !== 512) throw new RangeError('Non-text DXF legacy value')
    const unit = take(94), format = take(300)
    while (g[pos]?.code === 303) display += String(take(303))
    display += String(take(302))
    if (literal !== old || display !== old || pos !== g.length) throw new SyntaxError('Inconsistent DXF legacy cell value')
    const out = [tag(100, 'AcDbXrecord')]
    if (raw.cloning !== undefined) out.push(tag(280, raw.cloning))
    out.push(tag(93, flags & ~1), tag(90, 4))
    chunks(out, text, 2, 1, version)
    out.push(tag(94, unit), tag(300, format))
    chunks(out, text, 303, 302, version)
    replaceBody(edit, rec, 'AcDbXrecord', out)
    values[i] = dxfFieldTextChecksum(text)
  }
  const columns = data.columns.slice()
  columns[0] = { ...hashes, values }
  const fields = dxfDataTableFields({ ...data, columns })
  replaceBody(edit, r, String(fields[0]!.value), fields)
}

type Label = { record: DxfRecord; x: number; y: number }
const epsilon = 1e-8
function labelIndex(records: readonly DxfRecord[]) {
  const map = new Map<string, Label[]>()
  for (const record of records) {
    if (record.type !== 'MTEXT') continue
    const [x, y] = dxfPoint(record)
    const key = Math.floor(x / epsilon) + ',' + Math.floor(y / epsilon)
    const bucket = map.get(key)
    if (bucket) bucket.push({ record, x, y })
    else map.set(key, [{ record, x, y }])
  }
  return map
}
function findLabel(labels: Map<string, Label[]>, x: number, y: number) {
  const bx = Math.floor(x / epsilon), by = Math.floor(y / epsilon)
  let found: DxfRecord | undefined
  for (let dx = -1; dx <= 1; dx++)for (let dy = -1; dy <= 1; dy++) {
    const bucket = labels.get((bx + dx) + ',' + (by + dy))
    if (!bucket) continue
    for (const p of bucket) {
      if (Math.abs(p.x - x) >= epsilon || Math.abs(p.y - y) >= epsilon) continue
      if (found && found !== p.record) throw new SyntaxError('Duplicate DXF cell labels')
      found = p.record
    }
  }
  return found
}
function updateLabel(edit: Edit, removed: Set<string>, version: string, r: DxfRecord, text: string) {
  if (!text) {
    const links = dxfObjectLinks(r)
    if (links.extension || links.reactors.length) throw new RangeError('Referenced DXF table label')
    removed.add(recordId(r))
    schedule(edit, r, [])
    return
  }
  const start = r.groups.findIndex(g => g.code === 100 && g.value === 'AcDbMText')
  if (start < 0) throw new SyntaxError('Missing DXF table MTEXT')
  const groups = r.groups.slice(0, start + 1)
  let changed = false
  for (let j = start + 1; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (!changed && g.code === 3) continue
    if (!changed && g.code === 1) {
      for (const part of mtext(text, version)) groups.push(part)
      changed = true
    } else groups.push(g)
  }
  if (!changed) throw new SyntaxError('Missing DXF label text')
  schedule(edit, r, groups)
}


function checkLinks(t: Table, content?: DxfTableContent, geometry?: DxfTableGeometryData) {
  const cols = t.columnWidths.length, rows = t.rowHeights.length
  if (geometry && (geometry.rows !== rows || geometry.columns !== cols)) throw new SyntaxError('Inconsistent DXF linked geometry')
  if (!content) return
  if (content.rows.length !== rows || content.columns.length !== cols || objectId(content.styleHandle) !== objectId(t.styleHandle!)) throw new SyntaxError('Inconsistent DXF linked table')
  if (content.rows.some((r, i) => Math.abs(r.height - t.rowHeights[i]!) > 1e-8) || content.columns.some((c, i) => Math.abs(c.width - t.columnWidths[i]!) > 1e-8)) throw new SyntaxError('Inconsistent DXF row or column sizes')
  const merged = new Map(content.merges.map(m => [m.top * cols + m.left, m]))
  for (let i = 0; i < t.cells.length; i++) {
    const cell = t.cells[i]!, range = merged.get(i)
    if ((cell.rowSpan ?? 1) !== (range ? range.bottom - range.top + 1 : 1) || (cell.colSpan ?? 1) !== (range ? range.right - range.left + 1 : 1)) throw new SyntaxError('Inconsistent DXF cell merges')
  }
}

/** Change literal cells atomically, including their MTEXT entities and linked values. */
export function setDxfTableText(doc: DxfDocument, r: DxfRecord, edits: readonly DxfTableTextEdit[]): void {
  const version = dxfVersion(doc), t = dxfLinkedTable(doc, r)
  if (r.end - r.start !== r.groups.length || r.groups.some((g, i) => doc.groups[r.start + i] !== g)) throw new RangeError('Stale DXF table')
  const index = dxfHandles(doc)
  const style = dxfTableStyle(index.get(objectId(t.styleHandle!))!)
  const grid = tableLayout(t, style)
  const changes = new Map<number, DxfTableTextEdit>(), seen = new Set<number>()
  for (const change of edits) {
    const i = whole(change.row, 0, t.rowHeights.length - 1) * grid.cols + whole(change.column, 0, grid.cols - 1)
    const c = t.cells[i]!
    if (grid.owners[i] !== i) throw new RangeError('Cannot edit a covered DXF cell')
    if (c.kind !== 'text' || c.fieldHandle || c.value && ![0, 4, 512].includes(c.value.dataType)) throw new RangeError('Expected a literal DXF text cell')
    if (/[\x00\r\n]/.test(change.text)) throw new RangeError('Invalid DXF table text')
    if (seen.has(i)) throw new RangeError('Repeated DXF cell edit')
    seen.add(i)
    if ((c.text ?? '') !== change.text) changes.set(i, change)
  }
  if (!changes.size) return
  for (const section of ['ENTITIES', 'BLOCKS']) for (const record of dxfRecords(doc, section)) {
    if (record.start !== r.start && ['ACAD_TABLE', 'INSERT', 'DIMENSION'].includes(record.type) &&
      String(dxfValue(record, 2)).toUpperCase() === t.blockName!.toUpperCase()) throw new RangeError('Shared DXF table picture')
  }
  const picture = dxfBlocks(doc).find(b => b.name === t.blockName)
  if (!picture || objectOwner(picture.header) !== objectId(t.blockHandle!)) throw new SyntaxError('Missing DXF table picture')
  const links = relations(index, r)
  const content = links.content && dxfTableContent(links.content)
  const geometry = links.geometry && dxfTableGeometryData(links.geometry)
  checkLinks(t, content, geometry)
  const rows = content?.rows.map(row => ({ ...row, cells: row.cells.slice() }))
  const frames = geometry?.cells.slice()
  const cells = t.cells.slice()
  const edit = drawingEdit(doc, version)
  const labels = labelIndex(picture.records), removed = new Set<string>()
  const attachments = new AppendAttachments(doc, edit.handle)
  for (const [i, change] of changes) {
    const { row, column, text } = change
    const c = cells[i]!, old = c.text ?? ''
    if (c.value?.display !== undefined && c.value.display !== old) throw new RangeError('Formatted DXF table value requires evaluation')
    const layout = cellLayout(t, style, grid, i)
    const label = layout.label
    const found = findLabel(labels, layout.px, layout.py)
    if (!!found !== !!old || found && dxfText(found) !== old) throw new SyntaxError('Inconsistent DXF table label')
    if (found) updateLabel(edit, removed, version, found, text)
    else {
      positive(label.width)
      const groups: DxfGroup[] = []
      emitEntity(groups, { ...label, text }, version, t.blockHandle!, edit.handle, attachments)
      edit.inserts.push({ at: picture.end.start, groups })
    }
    const next: DxfTableCell = { ...c, text }
    if (version >= 'AC1021') next.value = { flags: (c.value?.flags ?? 2) & ~1, dataType: 4, unitType: c.value?.unitType ?? 0, format: c.value?.format ?? '', display: text }
    cells[i] = next
    if (rows) rows[row]!.cells[column] = updateContent(rows[row]!.cells[column]!, old, text, version >= 'AC1021')
    if (frames) frames[i] = updateGeometry(frames[i]!, layout, change)
  }
  if (removed.size) for (const g of doc.groups) {
    if ((g.code >= 330 && g.code <= 369 || g.code === 1005) && typeof g.value === 'string' && /^[0-9a-f]{1,16}$/i.test(g.value) && removed.has(objectId(g.value))) throw new RangeError('Referenced DXF table label')
  }
  if (links.legacy) updateLegacy(edit, index, links.legacy, dxfDataTable(links.legacy), t, changes, version)
  if (links.content && content && rows) replaceBody(edit, links.content, 'AcDbLinkedData', dxfTableContentFields({ ...content, rows }))
  if (links.geometry && geometry && frames) replaceBody(edit, links.geometry, 'AcDbTableGeometry', dxfTableGeometryFields({ ...geometry, cells: frames }))
  // Cached graphics may use glyph advances, line wrapping and font substitutions.
  // Discard the optional picture stream when replacing the authoritative block.
  replaceBody(edit, { ...r, groups: replaceGraphics(r, null) }, 'AcDbBlockReference', dxfTableFields({ ...t, cells }, version))
  edit.commitClasses(new Map())
}
