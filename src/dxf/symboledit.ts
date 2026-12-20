import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, dxfValue, replaceDxfRecord, type DxfRecord } from './document.js'
import { drawingEdit, type DxfLayer } from './drawing.js'
import { dxfTables, dxfBinaryGroups, type DxfContainer } from './sections.js'
import { boundPattern, dxfAppIdFields, layerKey, newLayerFields, styleKey, type DxfLineType, type DxfAppId } from './symbols.js'
import { dxfTextStyle, dxfTextStyleFields, styleRows, type DxfTextStyle } from './textstyle.js'
import { dxfBlockRecord, dxfBlockUnitData } from './blockrecords.js'
import { objectId } from './namedobjects.js'
import { tag, whole } from './fields.js'

export interface DxfSymbolChanges {
  applications?: readonly DxfAppId[]
  layers?: readonly DxfLayer[]
  textStyles?: readonly DxfTextStyle[]
  lineTypes?: readonly DxfLineType[]
}
export interface DxfBlockReference {
  handle: string
  record?: DxfRecord
  status: 'null' | 'missing' | 'matched' | 'other' | 'mismatch'
}

/** Check explicit BLKREFS slots without inferring links from unlisted entities. */
export function dxfBlockReferences(record: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfBlockReference[] {
  const block = dxfBlockRecord(record)
  const result: DxfBlockReference[] = []
  for (const handle of block.references ?? []) {
    const key = objectId(handle)
    if (key === '0') { result.push({ handle, status: 'null' }); continue }
    const target = index.get(key)
    if (!target) { result.push({ handle, status: 'missing' }); continue }
    const name = target.type === 'INSERT' || target.type === 'ACAD_TABLE' ? dxfValue(target, 2) : undefined
    const status = name === undefined ? 'other' : String(name).toUpperCase() === block.name.toUpperCase() ? 'matched' : 'mismatch'
    result.push({ handle, record: target, status })
  }
  return result
}

const codes = {
  APPID: new Set([2, 70]),
  LTYPE: new Set([2, 70, 3, 72, 73, 40, 49, 74, 75, 340, 46, 50, 44, 45, 9]),
  LAYER: new Set([2, 70, 62, 420, 430, 6, 290, 370, 390, 347, 348]),
  STYLE: new Set([2, 70, 40, 41, 50, 71, 42, 3, 4])
}
type Table = keyof typeof codes
const markers: Record<Table, string> = { APPID: 'RegApp', LTYPE: 'Linetype', LAYER: 'Layer', STYLE: 'TextStyle' }

function rowKey(r: DxfRecord) {
  if (r.type === 'STYLE') {
    const style = dxfTextStyle(r), shape = !!(style.flags & 1)
    return styleKey(shape ? style.font : style.name, shape)
  }
  const name = dxfValue(r, 2)
  if (typeof name !== 'string') throw new SyntaxError('Missing DXF symbol name')
  return name.toUpperCase()
}

// Keep the existing handle, owner, control groups, comments and unrelated application data.
function replaceFields(r: DxfRecord, table: Table, fields: DxfGroup[]) {
  const result: DxfGroup[] = []
  const split = fields.findIndex(g => g.code === 1001)
  const xdata = split < 0 ? [] : fields.slice(split)
  const applications = new Set(xdata.filter(g => g.code === 1001).map(g => String(g.value).toUpperCase()))
  let depth = 0, written = false, skip = false, extended = false
  for (const g of r.groups) {
    if (g.code === 1001) {
      extended = true
      skip = applications.has(String(g.value).toUpperCase())
    }
    if (extended) {
      if (!skip || g.code === 999) result.push(g)
      continue
    }
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      if (depth < 0) throw new SyntaxError('Unexpected DXF control group')
    }
    if (depth || !codes[table].has(g.code)) result.push(g)
    else if (!written) {
      for (const f of fields) { if (f.code === 1001) break; result.push(f) }
      written = true
    }
  }
  if (!written || depth) throw new SyntaxError('Invalid DXF symbol record')
  for (const g of xdata) result.push(g)
  return result
}

interface TablePlan {
  source: DxfContainer
  rows: Map<string, DxfRecord>
  seen: Set<string>
  additions: DxfGroup[]
}

/** Insert or replace same-name symbols in one operation. References keep their old handles. */
export function setDxfSymbols(doc: DxfDocument, changes: DxfSymbolChanges): void {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1006') throw new RangeError('Editing DXF symbols requires R10 or later')
  const modern = version >= 'AC1012'
  const edit = drawingEdit(doc, version)
  const tables = new Map<Table, TablePlan>()
  for (const source of dxfTables(doc)) {
    const name = source.name.toUpperCase() as Table
    if (!Object.prototype.hasOwnProperty.call(codes, name)) continue
    if (tables.has(name)) throw new SyntaxError('Duplicate DXF table ' + name)
    const rows = new Map<string, DxfRecord>()
    for (const r of source.records) {
      if (r.type !== name) throw new SyntaxError('Unexpected DXF table member ' + r.type)
      const key = rowKey(r)
      if (rows.has(key)) throw new SyntaxError('Ambiguous DXF symbol ' + key)
      rows.set(key, r)
    }
    tables.set(name, { source, rows, additions: [], seen: new Set() })
  }
  function upsert(table: Table, key: string, fields: DxfGroup[]) {
    const plan = tables.get(table)
    if (!plan) throw new RangeError('Missing DXF symbol table ' + table)
    if (plan.seen.has(key)) throw new RangeError('Duplicate DXF symbol edit ' + key)
    plan.seen.add(key)
    const r = plan.rows.get(key)
    if (r) {
      const groups = replaceFields(r, table, fields)
      edit.inserts.push({ at: r.start, end: r.end, groups })
      return dxfValue(r, 5)
    }
    const out = plan.additions
    out.push(tag(0, table))
    let handle: string | undefined
    if (modern) {
      const id = dxfValue(plan.source.header, 5)
      if (typeof id !== 'string') throw new SyntaxError('Missing DXF table owner')
      handle = edit.handle()
      out.push(tag(5, handle), tag(330, id), tag(100, 'AcDbSymbolTableRecord'), tag(100, 'AcDb' + markers[table] + 'TableRecord'))
    }
    for (const g of fields) out.push(g)
    return handle
  }

  const ids = new Map<string, string>()
  for (const [key, r] of tables.get('STYLE')?.rows ?? []) {
    const id = dxfValue(r, 5)
    if (typeof id === 'string') ids.set(key, id)
  }
  const applications = new Set<string>()
  if (changes.textStyles?.length) styleRows(changes.textStyles, version)
  for (const style of changes.textStyles ?? []) {
    const shape = !!(style.flags & 1), key = styleKey(shape ? style.font : style.name, shape)
    const id = upsert('STYLE', key, dxfTextStyleFields(style))
    if (typeof id === 'string') ids.set(key, id)
    if (style.typeface) applications.add('ACAD')
  }
  for (const line of changes.lineTypes ?? []) upsert('LTYPE', line.name.toUpperCase(), boundPattern(line, ids, version))
  for (const layer of changes.layers ?? []) {
    const type = layer.lineType?.toUpperCase()
    const plan = tables.get('LTYPE')
    if (type && !plan?.seen.has(type) && !plan?.rows.has(type)) throw new RangeError('Unknown DXF layer line type ' + type)
    upsert('LAYER', layerKey(layer.name), newLayerFields(layer, version))
    for (const x of layer.xdata ?? []) applications.add(x.application)
  }
  for (const app of changes.applications ?? []) upsert('APPID', app.name.toUpperCase(), dxfAppIdFields(app))
  for (const name of applications) {
    const key = name.toUpperCase(), plan = tables.get('APPID')
    if (!plan?.seen.has(key) && !plan?.rows.has(key)) upsert('APPID', key, dxfAppIdFields({ name }))
  }
  for (const plan of tables.values()) {
    if (!plan.additions.length) continue
    const count = plan.source.header.groups.find(g => g.code === 70)
    const size = plan.rows.size + plan.additions.filter(g => g.code === 0).length
    if (count && typeof count.value === 'number' && count.value < size) edit.counts.push([count, whole(size, 1, 32767)])
    edit.inserts.push({ at: plan.source.end.start, groups: plan.additions })
  }
  if (edit.inserts.length) edit.commitClasses(new Map())
}

export interface DxfBlockUpdate {
  preview?: Uint8Array | null
  units?: number
  explodable?: boolean
  uniformScale?: boolean
}

/** Change block metadata in place. Retain the original layout and inverse links. */
export function setDxfBlockProperties(doc: DxfDocument, r: DxfRecord, change: DxfBlockUpdate): void {
  const source = dxfBlockRecord(r)
  const version = dxfVersion(doc)
  const flags = version >= 'AC1021'
  if (!flags && (change.explodable !== undefined || change.uniformScale !== undefined)) throw new RangeError('Block flags require AC1021')
  const legacy = change.units === undefined ? undefined : dxfBlockUnitData(source)
  const out: DxfGroup[] = [], add: DxfGroup[] = []
  if (change.preview !== undefined) {
    if (change.preview) {
      if (!change.preview.length) add.push(tag(310, new Uint8Array()))
      for (const v of dxfBinaryGroups(change.preview)) add.push(v)
    }
  }
  const values = new Map<number, number>()
  if (change.units !== undefined) {
    whole(change.units, 0, 24)
    if (flags || source.units !== undefined) values.set(70, change.units)
  }
  if (change.explodable !== undefined) values.set(280, +change.explodable)
  if (change.uniformScale !== undefined) values.set(281, +change.uniformScale)
  let depth = 0, slot = -1, extended = false, inAcad = false, unitsAt = -1
  for (const g of r.groups) {
    if (g.code === 1001) {
      extended = true
      inAcad = String(g.value).toUpperCase() === 'ACAD'
    }
    if (extended) {
      if (legacy && inAcad && g.code === 1000 && g.value === 'DesignCenter Data') unitsAt = out.length + 3
      out.push(out.length === unitsAt ? tag(1070, change.units!) : g)
      continue
    }
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
    }
    if (depth === 0) {
      if (g.code === 2 || g.code === 340) slot = out.length + 1
      if (change.preview !== undefined && g.code === 310) continue
      if (values.has(g.code)) {
        out.push(tag(g.code, values.get(g.code)!))
        values.delete(g.code)
        continue
      }
    }
    out.push(g)
  }
  if (slot < 0) throw new SyntaxError('Missing DXF block record name')
  let at = out.findIndex(g => g.code === 1001)
  if (at < 0) at = out.length
  if (values.size) out.splice(at, 0, ...Array.from(values, ([code, v]) => tag(code, v)))
  if (!flags && change.units !== undefined && !legacy) {
    const data = [tag(1000, 'DesignCenter Data'), tag(1002, '{'), tag(1070, 1), tag(1070, change.units), tag(1002, '}')]
    const existing = out.findIndex(g => g.code === 1001 && String(g.value).toUpperCase() === 'ACAD')
    if (existing < 0) out.push(tag(1001, 'ACAD'), ...data)
    else out.splice(existing + 1, 0, ...data)
  }
  const groups = out.slice(0, slot).concat(add, out.slice(slot))
  replaceDxfRecord(doc, r, groups)
}
