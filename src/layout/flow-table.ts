import { resolveMemberReference } from '../expression-language.js'
import type { TableElementDef, TableColumnElementDef, TableRowElementDef } from '../types/template.js'
import type { RenderGroup, RenderNode } from '../types/render.js'
import type { FontMap } from './engine.js'

// An unresolved image occupies its entire fixed box, even before it has children.
export const pendingImageBoxes = new WeakSet<RenderNode[]>()

// All cells crossing a cut must permit that cut. Runs and images stay atomic.
// The window clips fills and strokes, while excluded text is removed entirely
// so PDF extraction cannot see duplicate off-page fragments.
export function tableCut(nodes: RenderNode[], origin: number, start: number, end: number, fonts?: FontMap): number {
  let cut = end
  for (const n of nodes) {
    if (n.type === 'group' && !n.rotation && !n.affineTransform && !pendingImageBoxes.has(n.children)) {
      cut = tableCut(n.children, origin + n.y, start, cut, fonts)
    } else if (
      n.type === 'text' ||
      n.type === 'image' ||
      n.type === 'svg' ||
      n.type === 'group' ||
      n.type === 'formField'
    ) {
      const top = origin + n.y
      if (top < start - 1e-6 || top >= cut - 1e-6) continue
      let height: number
      if (n.type === 'text') {
        const m = fonts?.get(n.fontId)
        height = m ? m.getAscent(n.fontSize) - m.getDescent(n.fontSize) : n.fontSize
      } else height = n.height
      if (top + height > cut + 1e-6) cut = top
    }
  }
  return cut
}

function content(nodes: RenderNode[], origin: number, start: number, end: number): RenderNode[] {
  const result: RenderNode[] = []
  for (const n of nodes) {
    if (n.type === 'group' && !n.rotation && !n.affineTransform && !pendingImageBoxes.has(n.children)) {
      result.push({ ...n, children: content(n.children, origin + n.y, start, end) })
    } else if (
      n.type === 'text' ||
      n.type === 'image' ||
      n.type === 'svg' ||
      n.type === 'group' ||
      n.type === 'formField'
    ) {
      const top = origin + n.y
      if (top >= start - 1e-6 && top < end - 1e-6) result.push(n)
    } else result.push(n)
  }
  return result
}

export function tableWindow(
  rows: RenderGroup[],
  start: number,
  end: number,
  head: number,
  width: number,
): RenderGroup {
  const children: RenderNode[] = []
  for (const row of rows) {
    children.push({ ...row, y: row.y - start, children: content(row.children, row.y, start, end) })
  }
  return { type: 'group', x: 0, y: head, width, height: end - start, clip: true, children }
}

// Intrinsic widths from the unwrapped content. Distribute spare width by
// column weight and shrink toward minima proportionally when space is tight.
export function fitColumns(
  table: TableElementDef,
  rows: Record<string, unknown>[],
  width: number,
  fonts: FontMap,
): TableColumnElementDef[] {
  const columns = table.columns
  for (const c of columns) {
    if (!(c.width > 0) || (c.minWidth ?? 0) < 0 || (c.minWidth ?? 0) > (c.maxWidth ?? width)) {
      throw new Error('Invalid automatic column constraints')
    }
  }
  const sizes = columns.map((c) => c.minWidth ?? 0)
  const occupied = new Uint32Array(columns.length)
  let rowIndex = 0
  function measure(defs: TableRowElementDef[], data?: Record<string, unknown>): void {
    for (const row of defs) {
      let i = 0
      for (const cell of row.cells) {
        while (i < columns.length && occupied[i]! > rowIndex) i++
        const span = cell.colSpan ?? 1
        const col = columns[i]
        if (!col || i + span > columns.length) throw new Error('Invalid automatic table span')
        if (cell.elements?.length) throw new Error('Automatic width requires text cells')
        let value = cell.text ?? ''
        if (cell.expression) {
          const key = typeof cell.expression === 'string' && /^field\.(\w+)$/.exec(cell.expression)
          if (!key || !data) throw new Error('Automatic column sizing requires plain text or a detail field')
          value = String(resolveMemberReference(data, key[1]!) ?? '')
        }
        const fontId = cell.fontId ?? col.style?.fontId ?? 'default'
        const size = cell.fontSize ?? col.style?.fontSize ?? 10
        const pad = cell.padding ?? col.style?.padding ?? 2
        const measurer = fonts.get(fontId)
        if (!measurer) throw new Error('Missing table font: ' + fontId)
        let needed = 0
        for (const line of value.split(/\r\n|[\n\r]/)) {
          const length = measurer.measure(line, size).width
          needed = Math.max(needed, length)
        }
        for (let j = i; j < i + span; j++) {
          occupied[j] = rowIndex + (cell.rowSpan ?? 1)
          sizes[j] = Math.min(columns[j]!.maxWidth ?? width, Math.max(sizes[j]!, (needed + 2 * pad) / span))
        }
        i += span
      }
      rowIndex++
    }
  }
  measure(table.headerRows ?? [])
  for (const data of rows) measure(table.detailRows ?? [], data)
  measure(table.footerRows ?? [])
  let delta = width
  for (const size of sizes) delta -= size
  while (Math.abs(delta) > 1e-6) {
    let total = 0
    const weights: number[] = []
    for (let i = 0; i < columns.length; i++) {
      const c = columns[i]!
      const weight = delta < 0 ? sizes[i]! - (c.minWidth ?? 0) : sizes[i]! < (c.maxWidth ?? width) ? c.width : 0
      weights.push(weight)
      total += weight
    }
    if (total <= 0) throw new Error('Cannot satisfy automatic column constraints')
    let consumed = 0
    for (let i = 0; i < columns.length; i++) {
      const c = columns[i]!
      const size = Math.min(
        c.maxWidth ?? width,
        Math.max(c.minWidth ?? 0, sizes[i]! + (delta * weights[i]!) / total),
      )
      consumed += size - sizes[i]!
      sizes[i] = size
    }
    if (Math.abs(consumed) < 1e-9) throw new Error('Infeasible automatic table width')
    delta -= consumed
  }
  return columns.map((col, i) => ({ ...col, width: sizes[i]! }))
}
