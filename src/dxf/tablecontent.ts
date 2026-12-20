import type { DxfRecord } from './document.js'
import type { DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import { Fields, tag, whole, positive, point } from './fields.js'
import { readValue, writeValue, type DxfFieldValue } from './fielddata.js'
import { readFormat, writeFormat, readContentFormat, writeContentFormat, type DxfContentFormat, type DxfTableFormat } from './tableformat.js'

export interface DxfTableProperties {
  custom?: number
  properties?: readonly { key: string; value: DxfFieldValue }[]
  format?: DxfTableFormat
  styleId?: number
}

export type DxfTableItem = {
  attributes?: readonly { definition: string; text: string; index: number }[]
  format?: DxfContentFormat
} & ({ kind: 'value'; value: DxfFieldValue } | { kind: 'field' | 'block'; handle: string } | { kind: 'unknown' })
export interface DxfLinkedCell extends DxfTableProperties {
  state?: number
  tooltip?: string
  link?: { handle: string; rows: number; columns: number; flags: number }
  items: readonly DxfTableItem[]
}
export interface DxfTableContent {
  name: string
  description: string
  columns: readonly (DxfTableProperties & { name: string; width: number })[]
  rows: readonly (DxfTableProperties & { cells: readonly DxfLinkedCell[]; height: number })[]
  fields: readonly string[]
  format?: DxfTableFormat
  merges: readonly { top: number; left: number; bottom: number; right: number }[]
  styleHandle: string
}

function readProperties(f: Fields) {
  const custom = f.number(91)
  f.marker(301, 'CUSTOMDATA')
  f.marker(1, 'DATAMAP_BEGIN')
  const count = f.count(90), properties = []
  for (let j = 0; j < count; j++) {
    const key = f.text(300)
    f.marker(301, 'DATAMAP_VALUE')
    properties.push({ key, value: readValue(f) })
  }
  f.marker(309, 'DATAMAP_END')
  return { custom, properties }
}
function writeProperties(out: DxfGroup[], data: DxfTableProperties) {
  out.push(tag(91, data.custom ?? 0), tag(301, 'CUSTOMDATA'), tag(1, 'DATAMAP_BEGIN'), tag(90, data.properties?.length ?? 0))
  for (const p of data.properties ?? []) {
    out.push(tag(300, p.key), tag(301, 'DATAMAP_VALUE'))
    writeValue(out, p.value)
  }
  out.push(tag(309, 'DATAMAP_END'))
}
function readItem(f: Fields): DxfTableItem {
  f.marker(302, 'CONTENT')
  f.marker(1, 'CELLCONTENT_BEGIN')
  const type = f.number(90)
  let item: DxfTableItem
  if (type === 1) {
    f.marker(300, 'VALUE')
    item = { kind: 'value', value: readValue(f) }
  } else if (type === 2 || type === 4) item = { kind: type === 2 ? 'field' : 'block', handle: f.text(340) }
  else if (type === 0) item = { kind: 'unknown' }
  else throw new SyntaxError('Invalid DXF table content type')
  const count = f.count(91), attributes = []
  for (let j = 0; j < count; j++)attributes.push({ definition: f.text(330), text: f.text(301), index: f.number(92) })
  if (count) item.attributes = attributes
  f.marker(309, 'CELLCONTENT_END')
  f.marker(1, 'FORMATTEDCELLCONTENT_BEGIN')
  if (f.flag(170)) item.format = readContentFormat(f)
  f.marker(309, 'FORMATTEDCELLCONTENT_END')
  return item
}
function writeItem(out: DxfGroup[], item: DxfTableItem) {
  out.push(tag(302, 'CONTENT'), tag(1, 'CELLCONTENT_BEGIN'))
  if (item.kind === 'value') {
    out.push(tag(90, 1), tag(300, 'VALUE'))
    writeValue(out, item.value)
  } else if (item.kind === 'unknown') out.push(tag(90, 0))
  else out.push(tag(90, item.kind === 'block' ? 4 : 2), tag(340, item.handle))
  out.push(tag(91, item.attributes?.length ?? 0))
  for (const a of item.attributes ?? []) out.push(tag(330, a.definition), tag(301, a.text), tag(92, whole(a.index, 1, 0x7fffffff)))
  out.push(tag(309, 'CELLCONTENT_END'), tag(1, 'FORMATTEDCELLCONTENT_BEGIN'), tag(170, item.format ? 1 : 0))
  if (item.format) writeContentFormat(out, item.format)
  out.push(tag(309, 'FORMATTEDCELLCONTENT_END'))
}
function readCell(f: Fields): DxfLinkedCell {
  f.marker(300, 'CELL')
  f.marker(1, 'LINKEDTABLEDATACELL_BEGIN')
  const state = f.number(90), tooltip = f.text(300), p = readProperties(f)
  const link = f.flag(92) ? { handle: f.text(340), rows: f.number(93), columns: f.number(94), flags: f.number(96) } : undefined
  const count = f.count(95), items: DxfTableItem[] = []
  for (let j = 0; j < count; j++)items.push(readItem(f))
  f.marker(309, 'LINKEDTABLEDATACELL_END')
  const format = readFormat(f, 1)
  f.marker(1, 'TABLECELL_BEGIN')
  const styleId = f.number(90)
  if (f.number(91) !== 0) throw new SyntaxError('Unsupported inline DXF cell geometry')
  f.marker(309, 'TABLECELL_END')
  return { ...p, state, tooltip, link, items, format, styleId }
}
function writeCell(out: DxfGroup[], cell: DxfLinkedCell) {
  out.push(tag(300, 'CELL'), tag(1, 'LINKEDTABLEDATACELL_BEGIN'), tag(90, cell.state ?? 0), tag(300, cell.tooltip ?? ''))
  writeProperties(out, cell)
  const link = cell.link
  out.push(tag(92, link ? 1 : 0))
  if (link) out.push(tag(340, link.handle), tag(93, link.rows), tag(94, link.columns), tag(96, link.flags))
  out.push(tag(95, cell.items.length))
  for (const item of cell.items) writeItem(out, item)
  out.push(tag(309, 'LINKEDTABLEDATACELL_END'))
  writeFormat(out, 1, cell.format)
  out.push(tag(1, 'TABLECELL_BEGIN'), tag(90, cell.styleId ?? 0), tag(91, 0), tag(309, 'TABLECELL_END'))
}

function validate(content: DxfTableContent) {
  const cols = content.columns.length, rows = content.rows.length
  for (const col of content.columns) positive(col.width)
  for (const row of content.rows) {
    if (row.cells.length !== cols) throw new RangeError('DXF linked table column count mismatch')
    positive(row.height)
  }
  const covered = new Set<number>()
  for (const m of content.merges) {
    whole(m.top, 0, rows - 1)
    whole(m.bottom, m.top, rows - 1)
    whole(m.left, 0, cols - 1)
    whole(m.right, m.left, cols - 1)
    for (let j = m.top; j <= m.bottom; j++)for (let k = m.left; k <= m.right; k++) {
      const pos = j * cols + k
      if (covered.has(pos)) throw new RangeError('Overlapping DXF linked table merges')
      covered.add(pos)
    }
  }
}

export function dxfTableContent(record: DxfRecord): DxfTableContent {
  if (record.type !== 'TABLECONTENT') throw new RangeError('Expected DXF TABLECONTENT')
  const info = new Fields(record, 'AcDbLinkedData')
  const name = info.text(1), description = info.text(300)
  info.end()
  const f = new Fields(record, 'AcDbLinkedTableData')
  const nc = f.count(90), columns = []
  for (let i = 0; i < nc; i++) {
    f.marker(300, 'COLUMN')
    f.marker(1, 'LINKEDTABLEDATACOLUMN_BEGIN')
    const label = f.text(300), p = readProperties(f)
    f.marker(309, 'LINKEDTABLEDATACOLUMN_END')
    const format = readFormat(f, 3)
    f.marker(1, 'TABLECOLUMN_BEGIN')
    columns.push({ ...p, name: label, format, styleId: f.number(90), width: f.number(40) })
    f.marker(309, 'TABLECOLUMN_END')
  }
  const nr = f.count(91), rows = []
  for (let i = 0; i < nr; i++) {
    f.marker(301, 'ROW')
    f.marker(1, 'LINKEDTABLEDATAROW_BEGIN')
    if (f.count(90) !== nc) throw new SyntaxError('DXF row length mismatch')
    const cells: DxfLinkedCell[] = []
    for (let j = 0; j < nc; j++)cells.push(readCell(f))
    const p = readProperties(f)
    f.marker(309, 'LINKEDTABLEDATAROW_END')
    const format = readFormat(f, 2)
    f.marker(1, 'TABLEROW_BEGIN')
    rows.push({ ...p, cells, format, styleId: f.number(90), height: f.number(40) })
    f.marker(309, 'TABLEROW_END')
  }
  const nf = f.count(92), fields = []
  for (let i = 0; i < nf; i++)fields.push(f.text(360))
  f.end()
  const fmt = new Fields(record, 'AcDbFormattedTableData')
  const format = readFormat(fmt, 4)
  const nm = fmt.count(90), merges = []
  for (let i = 0; i < nm; i++)merges.push({ top: fmt.number(91), left: fmt.number(92), bottom: fmt.number(93), right: fmt.number(94) })
  fmt.end()
  const last = new Fields(record, 'AcDbTableContent')
  const styleHandle = last.text(340)
  last.end()
  const content = { name, description, columns, rows, fields, format, merges, styleHandle }
  validate(content)
  return content
}
export function dxfTableContentFields(content: DxfTableContent): DxfGroup[] {
  validate(content)
  const out = [tag(100, 'AcDbLinkedData'), tag(1, content.name), tag(300, content.description), tag(100, 'AcDbLinkedTableData'), tag(90, content.columns.length)]
  for (const col of content.columns) {
    out.push(tag(300, 'COLUMN'), tag(1, 'LINKEDTABLEDATACOLUMN_BEGIN'), tag(300, col.name))
    writeProperties(out, col)
    out.push(tag(309, 'LINKEDTABLEDATACOLUMN_END'))
    writeFormat(out, 3, col.format)
    out.push(tag(1, 'TABLECOLUMN_BEGIN'), tag(90, col.styleId ?? 0), tag(40, col.width), tag(309, 'TABLECOLUMN_END'))
  }
  out.push(tag(91, content.rows.length))
  for (const row of content.rows) {
    out.push(tag(301, 'ROW'), tag(1, 'LINKEDTABLEDATAROW_BEGIN'), tag(90, row.cells.length))
    for (const cell of row.cells) writeCell(out, cell)
    writeProperties(out, row)
    out.push(tag(309, 'LINKEDTABLEDATAROW_END'))
    writeFormat(out, 2, row.format)
    out.push(tag(1, 'TABLEROW_BEGIN'), tag(90, row.styleId ?? 0), tag(40, row.height), tag(309, 'TABLEROW_END'))
  }
  out.push(tag(92, content.fields.length))
  for (const id of content.fields) out.push(tag(360, id))
  out.push(tag(100, 'AcDbFormattedTableData'))
  writeFormat(out, 4, content.format)
  out.push(tag(90, content.merges.length))
  for (const m of content.merges) out.push(tag(91, m.top), tag(92, m.left), tag(93, m.bottom), tag(94, m.right))
  out.push(tag(100, 'AcDbTableContent'), tag(340, content.styleHandle))
  return out
}

export interface DxfCellGeometry {
  flags: number
  width: number
  height: number
  handle: string
  items: readonly { topLeft: DxfPoint; anchor: DxfPoint; contentWidth: number; contentHeight: number; width: number; height: number; flags: number }[]
}
export interface DxfTableGeometryData {
  rows: number
  columns: number
  cells: readonly DxfCellGeometry[]
}

export function dxfTableGeometryData(r: DxfRecord): DxfTableGeometryData {
  if (r.type !== 'TABLEGEOMETRY') throw new RangeError('Expected DXF TABLEGEOMETRY')
  const f = new Fields(r, 'AcDbTableGeometry')
  const rows = f.number(90), columns = f.number(91), count = f.count(92)
  if (rows < 0 || columns < 0 || count !== rows * columns) throw new SyntaxError('DXF geometry size mismatch')
  const cells: DxfCellGeometry[] = []
  for (let i = 0; i < count; i++) {
    const flags = f.number(93), width = f.number(40), height = f.number(41), handle = f.text(330)
    const n = f.count(94), items = []
    for (let j = 0; j < n; j++)items.push({
      topLeft: f.point(10), anchor: f.point(11), contentWidth: f.number(43),
      contentHeight: f.number(44), width: f.number(45), height: f.number(46), flags: f.number(95)
    })
    cells.push({ flags, width, height, handle, items })
  }
  f.end()
  return { rows, columns, cells }
}

export function dxfTableGeometryFields(g: DxfTableGeometryData): DxfGroup[] {
  if (g.rows < 0 || g.columns < 0 || g.rows * g.columns !== g.cells.length) throw new RangeError('DXF geometry size mismatch')
  const out = [tag(100, 'AcDbTableGeometry'), tag(90, g.rows), tag(91, g.columns), tag(92, g.cells.length)]
  for (const c of g.cells) {
    out.push(tag(93, c.flags), tag(40, c.width), tag(41, c.height), tag(330, c.handle), tag(94, c.items.length))
    for (const p of c.items) out.push(...point(10, p.topLeft), ...point(11, p.anchor), tag(43, p.contentWidth), tag(44, p.contentHeight), tag(45, p.width), tag(46, p.height), tag(95, p.flags))
  }
  return out
}
