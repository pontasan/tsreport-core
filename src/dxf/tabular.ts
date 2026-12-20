import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfDictionary } from './sections.js'
import { Fields, point, positive, tag, whole } from './fields.js'
import { put } from './annotation-fields.js'
import type { DxfPoint } from './entities.js'

export type DxfDataColumn = { type: number; name: string } & (
  | { code: 71; values: readonly boolean[] }
  | { code: 93 | 40; values: readonly number[] }
  | { code: 3 | 331 | 360 | 350 | 340 | 330; values: readonly string[] }
  | { code: 10 | 11; values: readonly DxfPoint[] }
  | { code: undefined; values: readonly [] }
)
export interface DxfDataTable {
  recordType?: 'DATATABLE' | 'ACDBDATATABLE'
  version: number
  name: string
  columns: readonly DxfDataColumn[]
}

function readColumn(f: Fields, rows: number): DxfDataColumn {
  const type = f.number(92), name = f.text(2)
  if (!rows) return { type, name, code: undefined, values: [] }
  if (f.is(71)) {
    const values: boolean[] = []
    for (let j = 0; j < rows; j++)values.push(f.flag(71))
    return { type, name, code: 71, values }
  }
  for (const code of [93, 40] as const) if (f.is(code)) {
    const values: number[] = []
    for (let j = 0; j < rows; j++)values.push(f.number(code))
    return { type, name, code, values }
  }
  for (const code of [3, 331, 360, 350, 340, 330] as const) if (f.is(code)) {
    const values: string[] = []
    for (let j = 0; j < rows; j++)values.push(f.text(code))
    return { type, name, code, values }
  }
  for (const code of [10, 11] as const) if (f.is(code)) {
    const values: DxfPoint[] = []
    for (let j = 0; j < rows; j++) {
      const xy = f.pair(code)
      if (code === 10 && !f.is(30)) values.push(xy)
      else values.push([...xy, f.number(code + 20)])
    }
    return { type, name, code, values }
  }
  throw new SyntaxError('Invalid DXF data column value')
}

export function dxfDataTable(r: DxfRecord): DxfDataTable {
  if (r.type !== 'DATATABLE' && r.type !== 'ACDBDATATABLE') throw new RangeError('Expected DXF DATATABLE')
  const f = new Fields(r, r.type === 'ACDBDATATABLE' ? r.type : 'AcDbDataTable')
  const version = f.number(70), count = f.count(90), rows = f.count(91), name = f.text(1)
  const columns: DxfDataColumn[] = []
  if (!count && rows) throw new SyntaxError('DXF data rows without columns')
  for (let i = 0; i < count; i++)columns.push(readColumn(f, rows))
  f.end()
  if (r.type === 'ACDBDATATABLE') return { version, name, columns, recordType: r.type }
  return { version, name, columns }
}

export function dxfDataTableFields(t: DxfDataTable): DxfGroup[] {
  const rows = t.columns[0]?.values.length ?? 0
  const out = [tag(100, t.recordType === 'ACDBDATATABLE' ? t.recordType : 'AcDbDataTable'), tag(70, t.version), tag(90, t.columns.length), tag(91, rows), tag(1, t.name)]
  for (const c of t.columns) {
    if (c.values.length !== rows) throw new RangeError('Inconsistent DXF data column lengths')
    out.push(tag(92, c.type), tag(2, c.name))
    if (c.code === undefined) continue
    if (c.code === 71) {
      for (const b of c.values) out.push(tag(71, b ? 1 : 0))
    } else if (c.code === 10 || c.code === 11) {
      for (const p of c.values) {
        if (c.code === 10 && p[2] === undefined) out.push(tag(10, p[0]), tag(20, p[1]))
        else out.push(...point(c.code, p))
      }
    } else {
      for (const value of c.values) {
        if (typeof value !== 'string' && typeof value !== 'number') throw new RangeError('Invalid DXF data value')
        if (c.code === 93) whole(value as number, -2147483648, 2147483647)
        out.push(tag(c.code, value))
      }
    }
  }
  return out
}

export interface DxfTableBorder {
  weight?: number
  visible?: boolean
  color?: number
}
export interface DxfTableRowStyle {
  textStyle?: string
  height: number
  alignment: number
  color?: number
  fillColor?: number
  fill?: boolean
  dataType?: number
  unitType?: number
  format?: string
  /** Top, horizontal inside, bottom, left, vertical inside, right. */
  borders?: readonly DxfTableBorder[]
}
export interface DxfTableStyle {
  version?: number
  description: string
  flow: number
  flags: number
  horizontalMargin: number
  verticalMargin: number
  suppressTitle: boolean
  suppressHeader: boolean
  data: DxfTableRowStyle
  title: DxfTableRowStyle
  header: DxfTableRowStyle
}

function rowStyle(f: Fields): DxfTableRowStyle {
  const textStyle = f.is(7) ? f.text(7) : undefined
  const height = positive(f.number(140)), alignment = whole(f.number(170), 1, 9)
  const color = f.is(62) ? f.number(62) : undefined
  const fillColor = f.is(63) ? f.number(63) : undefined
  const fill = f.is(283) ? f.flag(283) : undefined
  const dataType = f.is(90) ? f.number(90) : undefined, unitType = f.is(91) ? f.number(91) : undefined
  const format = f.is(1) ? f.text(1) : undefined
  const borders: DxfTableBorder[] = []
  for (let j = 0; j < 6; j++) {
    borders.push({
      weight: f.is(274 + j) ? f.number(274 + j) : undefined, visible: f.is(284 + j) ? f.flag(284 + j) : undefined,
      color: f.is(64 + j) ? f.number(64 + j) : undefined
    })
  }
  return { textStyle, height, alignment, color, fillColor, fill, dataType, unitType, format, borders }
}

export function dxfTableStyle(r: DxfRecord): DxfTableStyle {
  if (r.type !== 'TABLESTYLE') throw new RangeError('Expected DXF TABLESTYLE')
  const f = new Fields(r, 'AcDbTableStyle')
  const version = f.is(280) ? f.number(280) : undefined
  const description = f.text(3), flow = whole(f.number(70), 0, 1), flags = f.number(71)
  const horizontalMargin = f.number(40), verticalMargin = f.number(41), suppressTitle = f.flag(280), suppressHeader = f.flag(281)
  const data = rowStyle(f), title = rowStyle(f), header = rowStyle(f)
  f.end()
  return { version, description, flow, flags, horizontalMargin, verticalMargin, suppressTitle, suppressHeader, data, title, header }
}

export function dxfTableStyleFields(s: DxfTableStyle): DxfGroup[] {
  if (s.description.length > 255 || s.horizontalMargin < 0 || s.verticalMargin < 0) throw new RangeError('Invalid DXF table style')
  const out = [tag(100, 'AcDbTableStyle')]
  put(out, 280, s.version)
  out.push(tag(3, s.description), tag(70, whole(s.flow, 0, 1)), tag(71, s.flags), tag(40, s.horizontalMargin), tag(41, s.verticalMargin),
    tag(280, s.suppressTitle ? 1 : 0), tag(281, s.suppressHeader ? 1 : 0))
  for (const row of [s.data, s.title, s.header]) {
    put(out, 7, row.textStyle)
    out.push(tag(140, positive(row.height)), tag(170, whole(row.alignment, 1, 9)))
    put(out, 62, row.color)
    put(out, 63, row.fillColor)
    if (row.fill !== undefined) put(out, 283, row.fill ? 1 : 0)
    put(out, 90, row.dataType)
    put(out, 91, row.unitType)
    put(out, 1, row.format)
    if (row.borders && row.borders.length !== 6) throw new RangeError('Expected six DXF table border styles')
    for (const [i, b] of (row.borders ?? []).entries()) {
      put(out, 274 + i, b.weight)
      if (b.visible !== undefined) put(out, 284 + i, b.visible ? 1 : 0)
      put(out, 64 + i, b.color)
    }
  }
  return out
}

export function dxfTableStyles(doc: DxfDocument): Map<string, DxfRecord> {
  const objects = dxfRecords(doc, 'OBJECTS'), result = new Map<string, DxfRecord>()
  if (objects[0]?.type !== 'DICTIONARY') return result
  const dict = dxfDictionary(objects[0]).get('ACAD_TABLESTYLE')
  if (!dict) return result
  const directory = objects.find(r => r.type === 'DICTIONARY' && dxfValue(r, 5) === dict)
  if (!directory) throw new SyntaxError('Missing DXF table style dictionary')
  const styles = new Map(objects.filter(r => r.type === 'TABLESTYLE').map(r => [dxfValue(r, 5), r]))
  for (const [name, id] of dxfDictionary(directory)) {
    const r = styles.get(id)
    if (!r) throw new SyntaxError('Missing DXF table style ' + name)
    result.set(name, r)
  }
  return result
}

export function setDxfDataTable(doc: DxfDocument, r: DxfRecord, t: DxfDataTable): void {
  const recordType = dxfDataTable(r).recordType ?? 'DATATABLE'
  if (t.recordType && t.recordType !== recordType) throw new RangeError('Cannot change DXF data table class in place')
  const start = r.groups.findIndex(g => g.code === 100 && g.value === (recordType === 'ACDBDATATABLE' ? recordType : 'AcDbDataTable'))
  let end = start + 1
  while (end < r.groups.length && r.groups[end]!.code !== 100 && r.groups[end]!.code !== 1001) end++
  const comments = r.groups.slice(start, end).filter(g => g.code === 999)
  replaceDxfRecord(doc, r, r.groups.slice(0, start).concat(dxfDataTableFields({ ...t, recordType }), comments, r.groups.slice(end)))
}
