import type { DxfRecord } from './document.js'
import type { DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import type { DxfTableBorder } from './tabular.js'
import { Fields, tag, point, whole, positive } from './fields.js'
import { annotationBody, coordinates, textAt, put } from './annotation-fields.js'
import { legacy } from './strings.js'

export interface DxfCellValue {
  flags: number
  dataType: number
  unitType: number
  format: string
  display: string
  /** Non-string value fields before the unit code, in file order. */
  payload?: readonly DxfGroup[]
}
export interface DxfTableCell {
  kind: 'text' | 'block'
  text?: string
  fieldHandle?: string
  blockHandle?: string
  blockName?: string
  blockScale?: number
  attributes?: readonly { handle: string; text: string }[]
  flags?: number
  merged?: boolean
  autoFit?: boolean
  colSpan?: number
  rowSpan?: number
  overrideFlags?: number
  virtualEdges?: number
  rotation?: number
  textStyle?: string
  height?: number
  alignment?: number
  color?: number
  fillColor?: number
  fill?: boolean
  borders?: { top?: DxfTableBorder; right?: DxfTableBorder; bottom?: DxfTableBorder; left?: DxfTableBorder }
  extendedFlags?: number
  value?: DxfCellValue
}
export interface DxfTable {
  type: 'ACAD_TABLE'
  position: DxfPoint
  direction?: DxfPoint
  blockName?: string
  blockHandle?: string
  style?: string
  styleHandle?: string
  version?: number
  flags?: number
  overrides?: number
  borderColors?: number
  borderWeights?: number
  borderVisibility?: number
  rowHeights: readonly number[]
  columnWidths: readonly number[]
  /** Row-major, including covered cells of merged ranges. */
  cells: readonly DxfTableCell[]
  /** Table-wide settings after the last cell. */
  overrideFields?: readonly DxfGroup[]
}

export function chunks(out: DxfGroup[], text: string, part: number, last: number, version: string) {
  let buf = '', n = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    const size = cp < 128 ? 1 : legacy(version) ? 7 * ch.length : cp < 2048 ? 2 : cp < 65536 ? 3 : 4
    if (n + size > 250) { out.push(tag(part, buf)); buf = ''; n = 0 }
    buf += ch
    n += size
  }
  out.push(tag(last, buf))
}

function textChunks(f: Fields, part: number, last: number): string {
  const s: string[] = []
  while (f.is(part)) s.push(f.text(part))
  s.push(f.text(last))
  return s.join('')
}
function readValue(f: Fields, c: DxfTableCell): void {
  c.extendedFlags = f.number(92)
  if (f.text(301) !== 'CELL_VALUE') throw new SyntaxError('Missing DXF cell value delimiter')
  const flags = f.number(93), dataType = f.number(90)
  if (f.is(2) || f.is(1)) c.text = textChunks(f, 2, 1)
  const payload = f.until(94)
  if (payload.some(g => g.code === 171 || g.code === 304 || g.code === 301)) throw new SyntaxError('Invalid DXF cell value payload')
  const unitType = f.number(94), format = f.text(300), display = textChunks(f, 303, 302)
  if (f.text(304) !== 'ACVALUE_END') throw new SyntaxError('Unclosed DXF cell value')
  c.value = { flags, dataType, unitType, format, display }
  if (payload.length) c.value.payload = payload
}

const sides = ['top', 'right', 'bottom', 'left'] as const
const borderIndex = [5, 1, 2, 4]
function readOverrides(f: Fields, c: DxfTableCell): void {
  while (true) {
    if (f.is(7)) c.textStyle = f.text(7)
    else if (f.is(140)) c.height = positive(f.number(140))
    else if (f.is(170)) c.alignment = whole(f.number(170), 1, 9)
    else if (f.is(64)) c.color = f.number(64)
    else if (f.is(63)) c.fillColor = f.number(63)
    else if (f.is(283)) c.fill = f.flag(283)
    else {
      let found = false
      for (let i = 0; i < 4; i++) {
        const n = borderIndex[i]!
        if (!f.is(64 + n) && !f.is(274 + n) && !f.is(284 + n)) continue
        const borders = c.borders ?? (c.borders = {})
        const side = sides[i]!, b = borders[side] ?? (borders[side] = {})
        if (f.is(64 + n)) b.color = f.number(64 + n)
        else if (f.is(274 + n)) b.weight = f.number(274 + n)
        else b.visible = f.flag(284 + n)
        found = true
        break
      }
      if (!found) return
    }
  }
}
function readCell(f: Fields): DxfTableCell {
  const kind = whole(f.number(171), 1, 2) === 1 ? 'text' : 'block'
  const c: DxfTableCell = { kind, flags: f.number(172), merged: f.flag(173), autoFit: f.flag(174), colSpan: f.number(175), rowSpan: f.number(176) }
  const modern = f.is(91)
  c.overrideFlags = f.number(modern ? 91 : 177)
  c.virtualEdges = f.number(178)
  c.rotation = f.number(145)
  if (kind === 'block') {
    c.blockHandle = f.text(340)
    c.blockScale = f.number(144)
    if (f.is(179)) {
      const count = f.count(179), attributes = []
      for (let i = 0; i < count; i++)attributes.push({ handle: f.text(331), text: f.text(300) })
      c.attributes = attributes
    }
  } else if (f.is(344)) c.fieldHandle = f.text(344)
  else if (f.is(2) || f.is(1)) c.text = textChunks(f, 2, 1)
  readOverrides(f, c)
  if (modern && f.is(92)) readValue(f, c)
  return c
}

/** Map every slot to the index of the cell that owns it. */
export function dxfTableOwners(t: DxfTable): Int32Array {
  const cols = t.columnWidths.length, rows = t.rowHeights.length
  if (!cols || !rows || rows * cols !== t.cells.length) throw new RangeError('DXF table size mismatch')
  for (const v of t.rowHeights) positive(v)
  for (const v of t.columnWidths) positive(v)
  const ids = new Int32Array(t.cells.length).fill(-1)
  for (let i = 0; i < t.cells.length; i++) {
    const c = t.cells[i]!, col = i % cols, row = Math.floor(i / cols)
    const w = whole(c.colSpan ?? 1, 1, cols - col), h = whole(c.rowSpan ?? 1, 1, rows - row)
    if (ids[i] !== -1) {
      if (c.merged === false || w !== 1 || h !== 1 || c.kind !== 'text' || c.text || c.fieldHandle) throw new RangeError('Overlapping DXF cells')
      continue
    }
    if (c.merged) throw new RangeError('Orphan DXF merged cell')
    for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) {
      const j = i + y * cols + x
      if (ids[j] !== -1) throw new RangeError('Overlapping DXF cells')
      ids[j] = i
    }
  }
  return ids
}

export function dxfTable(record: DxfRecord): DxfTable {
  if (record.type !== 'ACAD_TABLE') throw new RangeError('Expected DXF ACAD_TABLE')
  const base = annotationBody(record, 'AcDbBlockReference')
  const blockName = textAt(base, 2)
  if (!blockName) throw new SyntaxError('Missing DXF table block name')
  const f = new Fields(record, 'AcDbTable')
  const version = f.is(280) ? f.number(280) : undefined
  const styleHandle = f.text(342), blockHandle = f.text(343), direction = f.point(11)
  const flags = f.number(90), rows = f.count(91), cols = f.count(92)
  if (!rows || !cols || rows * cols > record.groups.length) throw new SyntaxError('Invalid DXF table dimensions')
  const overrides = f.number(93), borderColors = f.number(94), borderWeights = f.number(95), borderVisibility = f.number(96)
  const rowHeights: number[] = [], columnWidths: number[] = [], cells: DxfTableCell[] = []
  for (let i = 0; i < rows; i++)rowHeights.push(f.number(141))
  for (let i = 0; i < cols; i++)columnWidths.push(f.number(142))
  for (let i = 0; i < rows * cols; i++)cells.push(readCell(f))
  const overrideFields = f.until(171)
  f.end()
  const t: DxfTable = {
    type: 'ACAD_TABLE', position: coordinates(base, 10), direction, blockName, blockHandle, styleHandle, version, flags,
    overrides, borderColors, borderWeights, borderVisibility, rowHeights, columnWidths, cells
  }
  if (overrideFields.length) t.overrideFields = overrideFields
  dxfTableOwners(t)
  return t
}

function writeOverrides(out: DxfGroup[], c: DxfTableCell): void {
  put(out, 7, c.textStyle)
  if (c.height !== undefined) put(out, 140, positive(c.height))
  if (c.alignment !== undefined) put(out, 170, whole(c.alignment, 1, 9))
  put(out, 64, c.color)
  put(out, 63, c.fillColor)
  for (let j = 0; j < sides.length; j++) {
    const b = c.borders?.[sides[j]!]
    if (!b) continue
    const i = borderIndex[j]!
    put(out, 64 + i, b.color)
    put(out, 274 + i, b.weight)
    if (b.visible !== undefined) put(out, 284 + i, b.visible ? 1 : 0)
  }
  if (c.fill !== undefined) put(out, 283, c.fill ? 1 : 0)
}

function writeCell(out: DxfGroup[], c: DxfTableCell, merged: boolean, version: string): void {
  const block = c.kind === 'block', modern = version >= 'AC1021'
  out.push(tag(171, block ? 2 : 1), tag(172, c.flags ?? 0), tag(173, merged ? 1 : 0), tag(174, c.autoFit ? 1 : 0),
    tag(175, c.colSpan ?? 1), tag(176, c.rowSpan ?? 1), tag(modern ? 91 : 177, c.overrideFlags ?? 0), tag(178, c.virtualEdges ?? 0), tag(145, c.rotation ?? 0))
  if (block) {
    if (!c.blockHandle) throw new RangeError('Missing DXF cell block handle')
    out.push(tag(340, c.blockHandle), tag(144, positive(c.blockScale ?? 1)))
    if (c.attributes) {
      out.push(tag(179, whole(c.attributes.length, 0, 32767)))
      for (const a of c.attributes) out.push(tag(331, a.handle), tag(300, a.text))
    }
  } else if (c.fieldHandle) out.push(tag(344, c.fieldHandle))
  else if (!modern) chunks(out, c.text ?? '', 2, 1, version)
  writeOverrides(out, c)
  if (!modern) {
    if (c.value || c.extendedFlags !== undefined) throw new RangeError('Extended DXF cell data requires AC1021')
    return
  }
  const literal = !block && !c.fieldHandle && c.text !== undefined
  const v = c.value ?? { flags: literal ? 2 : 3, dataType: literal ? 4 : 0, unitType: 0, format: '', display: c.text ?? '', payload: literal ? undefined : [tag(91, 0)] }
  out.push(tag(92, c.extendedFlags ?? 0), tag(301, 'CELL_VALUE'), tag(93, v.flags), tag(90, v.dataType))
  if (literal) chunks(out, c.text!, 2, 1, version)
  for (const g of v.payload ?? []) {
    if ([0, 94, 100, 171, 301, 304].includes(g.code) || g.code >= 1000) throw new RangeError('Invalid DXF value field')
    out.push({ ...g })
  }
  out.push(tag(94, v.unitType), tag(300, v.format))
  chunks(out, v.display, 303, 302, version)
  out.push(tag(304, 'ACVALUE_END'))
}

/** Encode both subclasses after resolving destination handles. */
export function dxfTableFields(t: DxfTable, version = 'AC1032'): DxfGroup[] {
  if (version < 'AC1015' || !t.blockName || !t.styleHandle || !t.blockHandle) throw new RangeError('DXF table requires AC1015 and linked style and block')
  const owners = dxfTableOwners(t)
  const out = [tag(100, 'AcDbBlockReference'), tag(2, t.blockName), ...point(10, t.position), tag(100, 'AcDbTable')]
  put(out, 280, t.version)
  out.push(tag(342, t.styleHandle), tag(343, t.blockHandle), ...point(11, t.direction ?? [1, 0]), tag(90, t.flags ?? 22),
    tag(91, t.rowHeights.length), tag(92, t.columnWidths.length), tag(93, t.overrides ?? 0), tag(94, t.borderColors ?? 0),
    tag(95, t.borderWeights ?? 0), tag(96, t.borderVisibility ?? 0))
  for (const h of t.rowHeights) out.push(tag(141, h))
  for (const w of t.columnWidths) out.push(tag(142, w))
  for (let i = 0; i < t.cells.length; i++)writeCell(out, t.cells[i]!, owners[i] !== i, version)
  for (const g of t.overrideFields ?? []) {
    if (g.code === 0 || g.code === 100 || g.code === 171 || g.code >= 1000) throw new RangeError('Invalid DXF table override')
    out.push({ ...g })
  }
  return out
}
