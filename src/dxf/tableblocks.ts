import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfBlocks, dxfTables } from './sections.js'
import { dxfPrimitive } from './primitives.js'
import { dxfPrimitiveBounds } from './primitivegeometry.js'
import { coordinates } from './annotation-fields.js'
import { dxfRecords, dxfSections, dxfValue, type DxfRecord } from './document.js'
import type { DxfBlock } from './drawing.js'
import type { DxfEntity, DxfPoint } from './entities.js'
import { tag, positive, whole } from './fields.js'
import { dxfTable, dxfTableOwners, type DxfTable } from './tables.js'
import { dxfDataTableFields, dxfTableStyles, dxfTableStyle, dxfTableStyleFields, type DxfTableStyle, type DxfTableRowStyle, type DxfDataTable } from './tabular.js'

export interface DxfTabularOptions {
  tableStyles?: readonly { name: string; style: DxfTableStyle }[]
  dataTables?: readonly { key: string; table: DxfDataTable }[]
}

export function dxfLinkedTable(doc: DxfDocument, r: DxfRecord): DxfTable & { layer: string; style: string } {
  const t = dxfTable(r)
  const names = new Map<string, string>()
  for (const b of dxfRecords(doc, 'TABLES')) if (b.type === 'BLOCK_RECORD') names.set(String(dxfValue(b, 5)), String(dxfValue(b, 2)))
  if (names.get(t.blockHandle!) !== t.blockName) throw new SyntaxError('Mismatched DXF table block')
  const entry = [...dxfTableStyles(doc)].find(([, s]) => dxfValue(s, 5) === t.styleHandle)
  if (!entry) throw new SyntaxError('Missing DXF table style')
  const cells = t.cells.map(c => {
    if (c.kind === 'text') return c
    const blockName = names.get(c.blockHandle!)
    if (typeof blockName !== 'string') throw new SyntaxError('Missing DXF cell block')
    return { ...c, blockName }
  })
  return { ...t, style: entry[0], layer: String(dxfValue(r, 8) ?? '0'), cells }
}

function edges(sizes: readonly number[], sign: number) {
  const result = [0]
  let sum = 0
  for (const size of sizes) result.push(sum += sign * size)
  return result
}

function rowStyle(s: DxfTableStyle, row: number) {
  if (!s.suppressTitle && row === 0) return s.title
  if (!s.suppressHeader && row === (s.suppressTitle ? 0 : 1)) return s.header
  return s.data
}

function grid(out: DxfEntity[], t: DxfTable & { layer?: string }, owners: Int32Array, styles: DxfTableRowStyle[], x: number[], y: number[], vertical: boolean) {
  const cols = x.length - 1, rows = y.length - 1
  const across = vertical ? cols : rows, along = vertical ? rows : cols
  const stride = vertical ? 1 : cols
  for (let i = 0; i <= across; i++) {
    let line: Extract<DxfEntity, { type: 'LINE' }> | undefined
    for (let j = 0; j < along; j++) {
      const k = vertical ? j * cols + i : i * cols + j
      const a = i > 0 ? owners[k - stride]! : -1, b = i < across ? owners[k]! : -1
      if (a === b) { line = undefined; continue }
      const before = a < 0 ? undefined : t.cells[a]!.borders?.[vertical ? 'right' : 'bottom']
      const after = b < 0 ? undefined : t.cells[b]!.borders?.[vertical ? 'left' : 'top']
      const index = (vertical ? 3 : 0) + (i === 0 ? 0 : i === across ? 2 : 1)
      const base = styles[vertical ? j : Math.min(i, rows - 1)]!.borders?.[index]
      if (!(before?.visible ?? after?.visible ?? base?.visible ?? true)) { line = undefined; continue }
      const color = before?.color ?? after?.color ?? base?.color ?? 0
      const lineWeight = before?.weight ?? after?.weight ?? base?.weight ?? -2
      const end: DxfPoint = vertical ? [x[i]!, y[j + 1]!] : [x[j + 1]!, y[i]!]
      if (line && line.color === color && line.lineWeight === lineWeight) line.end = end
      else {
        const start: DxfPoint = vertical ? [x[i]!, y[j]!] : [x[j]!, y[i]!]
        line = { type: 'LINE', start, end, layer: t.layer, lineType: 'ByBlock', lineWeight, color }
        out.push(line)
      }
    }
  }
}

function anchor(lo: number, hi: number, alignment: number) {
  return alignment === 0 ? lo : alignment === 1 ? (lo + hi) / 2 : hi
}

// Compute the symbol extents about its insertion base in cell coordinates.
function extents(block: DxfBlock, rotation: number) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity
  const [bx, by] = block.base ?? [0, 0], cos = Math.cos(rotation), sin = Math.sin(rotation)
  const m = [cos, -sin, 0, by * sin - bx * cos, sin, cos, 0, -bx * sin - by * cos, 0, 0, 1, 0] as const
  for (const e of block.entities) {
    switch (e.type) {
      case 'LINE': case 'POINT': case 'CIRCLE': case 'ARC': case 'ELLIPSE':
      case 'TRACE': case 'SOLID': case '3DFACE': {
        const { min, max } = dxfPrimitiveBounds(e, m)
        xmin = Math.min(xmin, min[0])
        ymin = Math.min(ymin, min[1])
        xmax = Math.max(xmax, max[0])
        ymax = Math.max(ymax, max[1])
        break
      }
      default: throw new RangeError('Unsupported DXF cell symbol geometry ' + e.type)
    }
  }
  if (!block.entities.length) throw new RangeError('Empty DXF cell symbol')
  return { xmin, xmax, ymin, ymax }
}

export function tableLayout(t: DxfTable, s: DxfTableStyle) {
  const owners = dxfTableOwners(t), cols = t.columnWidths.length
  const x = edges(t.columnWidths, 1), y = edges(t.rowHeights, s.flow ? 1 : -1)
  const styles = t.rowHeights.map((_, i) => rowStyle(s, i))
  if (t.overrideFields?.length) throw new RangeError('Unsupported DXF table-wide picture overrides')
  return { owners, cols, x, y, styles }
}

export function cellLayout(t: DxfTable & { layer?: string }, s: DxfTableStyle, grid: ReturnType<typeof tableLayout>, i: number) {
  const { cols, x, y, styles } = grid, c = t.cells[i]!
  const row = Math.floor(i / cols), col = i % cols, style = styles[row]!
  const x1 = x[col]!, x2 = x[col + (c.colSpan ?? 1)]!, y1 = y[row]!, y2 = y[row + (c.rowSpan ?? 1)]!
  const top = Math.max(y1, y2), bottom = Math.min(y1, y2)
  const { layer } = t
  const attachment = whole(c.alignment ?? style.alignment, 1, 9)
  const h = (attachment - 1) % 3, v = Math.floor((attachment - 1) / 3)
  const width = x2 - x1 - 2 * s.horizontalMargin
  const px = anchor(x1 + s.horizontalMargin, x2 - s.horizontalMargin, h), py = anchor(top - s.verticalMargin, bottom + s.verticalMargin, v)
  const color = c.color ?? style.color ?? 0
  const extra: DxfGroup[] = []
  const name = c.textStyle ?? style.textStyle
  if (name) extra.push(tag(7, name))
  if (c.rotation) extra.push(tag(50, c.rotation))
  const label: Extract<DxfEntity, { type: 'MTEXT' }> & { width: number } = { type: 'MTEXT', layer, color, text: c.value?.display ?? c.text ?? '', position: [px, py], height: c.height ?? style.height, width, attachment, extra }
  return { style, x1, x2, top, bottom, h, v, px, py, label, verticalMargin: s.verticalMargin }
}

function picture(t: DxfTable & { layer?: string }, s: DxfTableStyle, blocks: ReadonlyMap<string, DxfBlock>) {
  const layout = tableLayout(t, s), { owners, x, y, styles } = layout
  const out: DxfEntity[] = [], fills: DxfEntity[] = [], cells = t.cells.slice()
  for (const [i, c] of cells.entries()) {
    if (owners[i] !== i) continue
    const { style, x1, x2, top, bottom, h, v, px, py, label } = cellLayout(t, s, layout, i)
    const { layer, color, width } = label
    if (c.fill ?? style.fill) fills.push({ type: 'SOLID', layer, color: c.fillColor ?? style.fillColor, corners: [[x1, top], [x2, top], [x1, bottom], [x2, bottom]] })
    if (c.fieldHandle || c.attributes?.length) throw new RangeError('Unbound DXF table field or attribute')
    if (c.kind === 'text' && !label.text) continue
    positive(width)
    if (c.kind === 'text') {
      out.push(label)
    } else {
      const block = blocks.get(c.blockName?.toUpperCase() ?? '')
      if (!block) throw new RangeError('Undefined DXF cell block ' + c.blockName)
      const rotation = c.rotation ?? 0
      const { xmin, xmax, ymin, ymax } = extents(block, rotation)
      const scale = c.autoFit ? positive(Math.min(width / (xmax - xmin), (top - bottom - 2 * s.verticalMargin) / (ymax - ymin))) : positive(c.blockScale ?? 1)
      const position: DxfPoint = [px - scale * anchor(xmin, xmax, h), py - scale * anchor(ymax, ymin, v)]
      out.push({ type: 'INSERT', name: block.name, layer, color, position, rotation: rotation * 180 / Math.PI, scale: [scale, scale, scale] })
      cells[i] = { ...c, blockScale: scale }
    }
  }
  grid(out, t, owners, styles, x, y, false)
  grid(out, t, owners, styles, x, y, true)
  return { entities: fills.concat(out), cells }
}

export function dxfTableGeometry(t: DxfTable & { layer?: string }, style: DxfTableStyle, blocks: readonly DxfBlock[] = []): DxfEntity[] {
  return picture(t, style, new Map(blocks.map(b => [b.name.toUpperCase(), b]))).entities
}

export class TableWriter {
  readonly counts = new Map<string, number>()
  readonly handles = new Map<string, string>()
  private readonly styles = new Map<string, { name: string; style: DxfTableStyle; id: string }>()
  private readonly data = new Map<string, { key: string; table: DxfDataTable; id: string }>()
  private readonly planned = new Map<DxfTable, { name: string; style: string; cells: DxfTable['cells'] }>()
  private readonly directory?: string
  private next = 1
  constructor(options: DxfTabularOptions, modern: boolean, allocate: () => string) {
    for (const entry of options.tableStyles ?? []) {
      const key = entry.name.toUpperCase()
      if (!key.trim() || this.styles.has(key)) throw new RangeError('Invalid or duplicate DXF table style')
      this.styles.set(key, { ...entry, id: allocate() })
    }
    for (const entry of options.dataTables ?? []) {
      const key = entry.key.toUpperCase()
      if (!key.trim() || key.startsWith('ACAD_') || this.data.has(key)) throw new RangeError('Invalid or duplicate DXF data table key')
      this.data.set(key, { ...entry, id: allocate() })
      const type = entry.table.recordType ?? 'DATATABLE'
      this.counts.set(type, (this.counts.get(type) ?? 0) + 1)
    }
    if (this.styles.size) {
      this.directory = allocate()
      this.counts.set('TABLESTYLE', this.styles.size)
    }
    if (!modern && this.counts.size) throw new RangeError('DXF table objects require AC1015')
  }
  plan(items: readonly DxfEntity[], blocks: Map<string, DxfBlock>) {
    for (const t of items) {
      if (t.type !== 'ACAD_TABLE' || this.planned.has(t)) continue
      const style = this.styles.get(t.style?.toUpperCase() ?? '')
      if (!style) throw new RangeError('Undefined DXF table style ' + t.style)
      const { entities, cells } = picture(t, style.style, blocks)
      while (blocks.has('*T' + this.next)) this.next++
      const name = '*T' + this.next++
      blocks.set(name, { name, entities })
      this.planned.set(t, { name, style: style.id, cells })
    }
  }
  name(t: DxfTable) { return this.planned.get(t)!.name }
  bind(t: DxfTable): DxfTable {
    const { name, style, cells } = this.planned.get(t)!
    return {
      ...t, blockName: name, blockHandle: this.handles.get(name), styleHandle: style,
      cells: cells.map(c => c.kind === 'block' ? { ...c, blockHandle: this.handles.get(c.blockName!.toUpperCase()) } : c)
    }
  }
  root(out: DxfGroup[]) {
    if (this.directory) out.push(tag(3, 'ACAD_TABLESTYLE'), tag(350, this.directory))
    for (const { key, id } of this.data.values()) out.push(tag(3, key), tag(350, id))
  }
  objects(out: DxfGroup[], root: string) {
    const owner = this.directory
    if (owner) {
      out.push(tag(0, 'DICTIONARY'), tag(5, owner), tag(330, root), tag(100, 'AcDbDictionary'), tag(281, 1))
      for (const { name, id } of this.styles.values()) out.push(tag(3, name), tag(350, id))
      for (const { id, style } of this.styles.values()) {
        out.push(tag(0, 'TABLESTYLE'), tag(5, id), tag(102, '{ACAD_REACTORS'), tag(330, owner), tag(102, '}'), tag(330, owner))
        for (const g of dxfTableStyleFields(style)) out.push(g)
      }
    }
    for (const { id, table } of this.data.values()) {
      out.push(tag(0, table.recordType ?? 'DATATABLE'), tag(5, id), tag(102, '{ACAD_REACTORS'), tag(330, root), tag(102, '}'), tag(330, root))
      for (const g of dxfDataTableFields(table)) out.push(g)
    }
  }
}

export function planTable(doc: DxfDocument, t: DxfTable, version: string, edit: {
  handle: () => string
  inserts: { at: number; groups: DxfGroup[] }[]
  counts: [DxfGroup, number][]
}, emit: (out: DxfGroup[], e: DxfEntity, owner: string) => void): DxfTable {
  const registered = [...dxfTableStyles(doc)].find(([name]) => name.toUpperCase() === t.style?.toUpperCase())
  if (!registered) throw new RangeError('Undefined DXF table style ' + t.style)
  const styleHandle = dxfValue(registered[1], 5)
  const entries = dxfTables(doc).find(b => b.name === 'BLOCK_RECORD')
  const section = dxfSections(doc).find(s => s.name === 'BLOCKS')
  if (!entries || !section || typeof styleHandle !== 'string') throw new SyntaxError('Missing DXF block or style registration')
  const owner = dxfValue(entries.header, 5)
  if (typeof owner !== 'string') throw new SyntaxError('Missing DXF block table handle')
  const ids = new Map<string, string>()
  for (const entry of entries.records) {
    const name = dxfValue(entry, 2), id = dxfValue(entry, 5)
    if (typeof name === 'string' && typeof id === 'string') ids.set(name.toUpperCase(), id)
  }
  const blocks = new Map<string, DxfBlock>()
  if (t.cells.some(c => c.kind === 'block')) {
    const all = new Map(dxfBlocks(doc).map(b => [b.name.toUpperCase(), b]))
    for (const c of t.cells) {
      if (c.kind !== 'block') continue
      const key = c.blockName?.toUpperCase() ?? ''
      if (blocks.has(key)) continue
      const b = all.get(key)
      if (!b || !ids.has(key)) throw new RangeError('Undefined DXF cell block ' + key)
      blocks.set(key, { name: b.name, base: coordinates(b.header.groups, 10), entities: b.records.map(dxfPrimitive) })
    }
  }
  const { entities, cells } = picture(t, dxfTableStyle(registered[1]), blocks)
  let index = 1
  while (ids.has('*T' + index)) index++
  const name = '*T' + index, handle = edit.handle()
  const fields = [tag(0, 'BLOCK_RECORD'), tag(5, handle), tag(330, owner), tag(100, 'AcDbSymbolTableRecord'), tag(100, 'AcDbBlockTableRecord'), tag(2, name), tag(340, '0')]
  if (version >= 'AC1021') fields.push(tag(70, 0), tag(280, 1), tag(281, 0))
  edit.inserts.push({ at: entries.end.start, groups: fields })
  const count = entries.header.groups.find(g => g.code === 70)
  if (count && typeof count.value === 'number' && count.value <= entries.records.length) edit.counts.push([count, entries.records.length + 1])
  const groups: DxfGroup[] = []
  function marker(type: string, sub: string) {
    groups.push(tag(0, type), tag(5, edit.handle()), tag(330, handle), tag(100, 'AcDbEntity'), tag(8, '0'), tag(100, sub))
  }
  marker('BLOCK', 'AcDbBlockBegin')
  groups.push(tag(2, name), tag(70, 1), tag(10, 0), tag(20, 0), tag(30, 0), tag(3, name), tag(1, ''))
  for (const e of entities) emit(groups, e, handle)
  marker('ENDBLK', 'AcDbBlockEnd')
  edit.inserts.push({ at: section.end, groups })
  return { ...t, styleHandle, blockHandle: handle, blockName: name, cells: cells.map(c => c.kind === 'block' ? { ...c, blockHandle: ids.get(c.blockName!.toUpperCase()) } : c) }
}
