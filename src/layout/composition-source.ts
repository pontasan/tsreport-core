import { parseSvgPath } from '../svg/svg-path-parser.js'
import { measureListings } from './composition-listings.js'
import { bindCellFields, imageFrequencies, type CellMark } from './composition-fields.js'
import type { ElementDef } from '../types/template.js'
import type { ImportedPage } from '../pdf/pdf-page-importer.js'
import type { GridMaster } from './grid.js'
import { paginateSection, type PageComposition, type PageDesign, type PagePattern, type PageRecord, type PageSection } from './composition.js'

export interface PageField {
  name: string
  kind: 'text' | 'image'
  /** Normalized field centre in a cell. */
  x: number
  y: number
}

export interface PageAnalysis {
  columns: number
  rows: number
  left: number
  top: number
  pitchX: number
  pitchY: number
  /** Absolute row boundaries measured from the top of the page. */
  rowEdges?: number[]
  /** Absolute column boundaries measured from the left of the page. */
  columnEdges?: number[]
  /** Logical card count across the full width of each photographic row. */
  rowColumns?: number[]
  order: 'row' | 'column'
  /** Physical row order. P = content, H = heading, . = unused. */
  slots: string
  fields: PageField[]
}

interface Mark {
  kind: PageField['kind']
  value: string
  x: number
  y: number
  size: number
}

type Matrix = [number, number, number, number, number, number]
const identity: Matrix = [1, 0, 0, 1, 0, 0]

function transform(matrix: Matrix, e: ElementDef): Matrix {
  const [a, b, c, d, x, y] = matrix
  if (e.type === 'image' && e.affineTransform) {
    // PDF image transforms map a y-up unit square, independent of the element box.
    const [u, v, w, z, dx, dy] = e.affineTransform
    return [(a * u + c * v) / e.width, (b * u + d * v) / e.width,
      -(a * w + c * z) / e.height, -(b * w + d * z) / e.height,
      x + a * (dx + w) + c * (dy + z), y + b * (dx + w) + d * (dy + z)]
  }
  const [u, v, w, z, dx, dy] = 'affineTransform' in e && e.affineTransform ? e.affineTransform : identity
  return [a * u + c * v, b * u + d * v, a * w + c * z, b * w + d * z,
    x + a * (e.x + dx) + c * (e.y + dy), y + b * (e.x + dx) + d * (e.y + dy)]
}

function centre(m: Matrix, e: ElementDef): [number, number] {
  return [m[4] + (m[0] * e.width + m[2] * e.height) / 2, m[5] + (m[1] * e.width + m[3] * e.height) / 2]
}

type Bounds = { x: number; y: number; width: number; height: number }

function bounds(m: Matrix, element: ElementDef): Bounds {
  const [cx, cy] = centre(m, element)
  const width = Math.abs(m[0] * element.width) + Math.abs(m[2] * element.height)
  const height = Math.abs(m[1] * element.width) + Math.abs(m[3] * element.height)
  return { x: cx - width / 2, y: cy - height / 2, width, height }
}

function intersect(a: Bounds, b: Bounds): Bounds {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y }
}

/** Conservative ink boxes for checking movement of imported artwork. */
export function designBounds(design: PageDesign, x: number, y: number): Bounds[] | undefined {
  const boxes: Bounds[] = []
  function visit(elements: ElementDef[], matrix: Matrix, root: boolean, clip?: Bounds): boolean {
    for (const e of elements) {
      if (('rotation' in e && e.rotation) || (root && e.type === 'image' && e.affineTransform)) return false
      const m = transform(matrix, e)
      if (e.type === 'frame' && e.elements) {
        const box = bounds(m, e)
        const visible = e.clipPath || e.clip ? (clip ? intersect(clip, box) : box) : clip
        if (!visit(e.elements, m, false, visible)) return false
        if (!e.border && e.mode !== 'opaque') continue
      }
      const box = bounds(m, e)
      const stroke = 'strokeWidth' in e ? e.strokeWidth : 'lineWidth' in e ? e.lineWidth : undefined
      const pad = (stroke ?? 0) * Math.max(Math.abs(m[0]) + Math.abs(m[2]), Math.abs(m[1]) + Math.abs(m[3])) / 2
      if (!Number.isFinite(box.x + box.y + box.width + box.height + pad)) return false
      const ink = { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 }
      const visible = clip ? intersect(ink, clip) : ink
      if (visible.width >= 0 && visible.height >= 0) boxes.push(visible)
    }
    return true
  }
  return visit(design.elements, [1, 0, 0, 1, x, y], true) ? boxes : undefined
}

export function sourceFields(design: PageDesign) {
  const fields: (Bounds & { path: string; name: string; element: ElementDef; size: number; imagePlacement?: Matrix })[] = []
  function visit(elements: ElementDef[], matrix: Matrix, prefix: string, clip?: Bounds) {
    for (const [index, element] of elements.entries()) {
      const m = transform(matrix, element)
      const path = prefix + index
      if (element.type === 'frame' && element.elements) {
        const box = bounds(m, element)
        visit(element.elements, m, path + '.', element.clipPath || element.clip ? clip ? intersect(clip, box) : box : clip)
        continue
      }
      const name = design.fields[path]
      if (name === undefined) continue
      const box = bounds(m, element)
      const visible = clip ? intersect(clip, box) : box
      if (visible.width <= 0 || visible.height <= 0) continue
      const size = element.type === 'path' && element.compositionText ? element.compositionText.size : box.height
      let imagePlacement: Matrix | undefined
      if (element.type === 'image' && (element.affineTransform || clip || m[0] !== 1 || m[1] || m[2] || m[3] !== 1)) {
        imagePlacement = [m[0] * element.width / visible.width, m[1] * element.width / visible.height,
          m[2] * element.height / visible.width, m[3] * element.height / visible.height,
          (m[4] - visible.x) / visible.width, (m[5] - visible.y) / visible.height]
      }
      fields.push({ ...visible, path, element, name, size, imagePlacement })
    }
  }
  visit(design.elements, identity, '')
  return fields
}

function mark(e: ElementDef, x: number, y: number): Mark | undefined {
  if (e.type === 'staticText') return { kind: 'text', x, y, value: e.text, size: e.height }
  if (e.type === 'path' && e.compositionText) return { kind: 'text', x, y, ...e.compositionText }
  if (e.type === 'image' && e.source) return { kind: 'image', x, y, value: e.source, size: e.width }
  return undefined
}

function childClip(e: Extract<ElementDef, { type: 'frame' }>, matrix: Matrix, clip?: Bounds) {
  if (!e.clipPath && !e.clip) return clip
  const box = bounds(matrix, e)
  return clip ? intersect(clip, box) : box
}

function markCentre(e: ElementDef, matrix: Matrix, clip?: Bounds): [number, number] | undefined {
  if (!clip || !(e.type === 'image' || e.type === 'staticText' || (e.type === 'path' && e.compositionText))) {
    return centre(matrix, e)
  }
  const box = intersect(clip, bounds(matrix, e))
  if (box.width > 0 && box.height > 0) return [box.x + box.width / 2, box.y + box.height / 2]
}

function visitMarks(page: Pick<ImportedPage, 'elements'>, marks: Mark[], artwork?: number[]): void {
  function visit(elements: ElementDef[], matrix: Matrix, clip?: Bounds): void {
    for (const e of elements) {
      const m = transform(matrix, e)
      if (e.type === 'frame' && e.elements) visit(e.elements, m, childClip(e, m, clip))
      else {
        const xy = markCentre(e, m, clip)
        if (!xy) continue
        const item = mark(e, xy[0], xy[1])
        if (item) marks.push(item)
        else if (artwork) artwork.push(xy[0], xy[1])
      }
    }
  }
  visit(page.elements, identity)
}

export function compositionMarks(page: Pick<ImportedPage, 'elements'>): Mark[] {
  const marks: Mark[] = []
  visitMarks(page, marks)
  return marks
}

export function compositionEvidence(page: ImportedPage, analysis: PageAnalysis): PageEvidence {
  const marks: Mark[] = []
  const artwork: number[] = []
  visitMarks(page, marks, artwork)
  return { analysis: measureListings(marks, analysis, page.height), width: page.width, height: page.height, artwork: Float64Array.from(artwork),
    marks: marks.map(({ x, y, kind }) => ({ x, y, kind })) }

}

// Width and height are unsigned. A PDF line may extend in the negative
// direction before its local transform, including a reflected y axis.
const ruleTolerance = 0.25

function ruleSegment(e: ElementDef, m: Matrix): Bounds | undefined {
  if (e.type !== 'path' && e.type !== 'line') return
  if (e.width && e.height) return
  let x = 0, y = 0, u = e.width, v = e.height
  if (e.type === 'path') {
    if (!e.stroke || e.strokeOpacity === 0 || e.viewBox || e.compositionText || e.pdfSourceVector) return
    const { commands, coords } = parseSvgPath(e.d)
    if (commands.length !== 2 || commands[0] !== 0 || commands[1] !== 1) return
    x = coords[0]!
    y = coords[1]!
    u = coords[2]!
    v = coords[3]!
  }
  const [a, b, c, d, tx, ty] = m
  const x1 = a * x + c * y + tx, y1 = b * x + d * y + ty
  const x2 = a * u + c * v + tx, y2 = b * u + d * v + ty
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
}

// Each full-width rule ends a heading. Independent dividers then run
// through the details, stopping before the next heading.
function measureBandedTable(page: ImportedPage, plan: PageAnalysis): PageAnalysis | undefined {
  const { columns, rows, left, top, pitchX, pitchY } = plan
  // The final divider can extend past the nominal pitch of a variable-height row.
  const bottom = Math.min(page.height, top + (rows + 0.5) * pitchY)
  const across: Bounds[] = [], down: Bounds[] = [], content: Bounds[] = []
  function visit(list: ElementDef[], matrix: Matrix, clip?: Bounds) {
    for (const e of list) {
      const m = transform(matrix, e)
      if (e.type === 'frame' && e.elements) {
        visit(e.elements, m, childClip(e, m, clip))
        continue
      }
      const field = e.type === 'staticText' || e.type === 'image' || (e.type === 'path' && e.compositionText)
      const box = field ? bounds(m, e) : ruleSegment(e, m)
      if (!box) continue
      const b = clip ? intersect(box, clip) : box
      if (b.width < 0 || b.height < 0 || b.y + b.height < top || b.y > bottom) continue
      if (field) {
        if (b.width > 0 && b.height > 0) content.push(b)
      } else if (b.height === 0 && b.y <= top + rows * pitchY && Math.abs(b.x - left) < pitchX / 2 && b.width >= columns * pitchX / 2) across.push(b)
      else if (b.width === 0 && b.height >= pitchY / 3) down.push(b)
    }
  }
  visit(page.elements, identity)
  if (across.length !== rows || down.length < rows * (columns - 1)) return
  across.sort((a, b) => a.y - b.y)
  const first = across[0]!
  const right = first.x + first.width
  if (first.x < 0 || right > page.width) return
  const rowEdges = [top]
  const columnEdges = [first.x]
  // Allow sub-point differences between separately drawn strokes.
  for (const [i, line] of across.entries()) {
    if (Math.abs(line.x - first.x) > ruleTolerance || Math.abs(line.x + line.width - right) > ruleTolerance ||
        line.y <= rowEdges[i * 2]! || line.y - rowEdges[i * 2]! >= pitchY / 2) return
    const limit = i + 1 < rows ? across[i + 1]!.y : bottom
    const cuts = down.filter(b => b.x > first.x && b.x < right && b.y < limit && b.y + b.height > line.y)
    if (cuts.length !== columns - 1) return
    cuts.sort((a, b) => a.x - b.x)
    const start = cuts[0]!.y, end = start + cuts[0]!.height
    if (start < line.y || start - line.y >= pitchY / 4 || end > limit) return
    for (const [j, cut] of cuts.entries()) {
      if (Math.abs(cut.y - start) > ruleTolerance || Math.abs(cut.y + cut.height - end) > ruleTolerance) return
      if (i === 0) columnEdges.push(cut.x)
      else if (Math.abs(cut.x - columnEdges[j + 1]!) > ruleTolerance) return
    }
    // A divider can end inside the last line of text. Include the
    // complete line, then verify that the following heading is separate.
    let edge = end
    for (const b of content) {
      if (b.x >= first.x && b.x + b.width <= right && b.y < end && b.y + b.height > end &&
          b.y + b.height / 2 <= end) edge = Math.max(edge, b.y + b.height)
    }
    if (edge > limit) return
    rowEdges.push(line.y, edge)
  }
  columnEdges.push(right)
  // A proposal can start in artwork above the first heading. Compare
  // the other heading depths and split only across a clear white gap.
  const depths = new Float64Array(rows)
  for (const b of content) {
    if (b.x < first.x || b.x + b.width > right) continue
    const r = trackAt(rowEdges, b.y)
    if (r >= 0 && r < rows * 2 && r % 2 === 0) depths[r / 2] = Math.max(depths[r / 2]!, rowEdges[r + 1]! - b.y)
  }
  let depth = 0
  for (let i = 1; i < rows; i++) depth = Math.max(depth, depths[i]!)
  if (depth > 0 && depths[0]! > 2 * depth) {
    let above = top, below = first.y
    for (const b of content) {
      if (b.x >= right || b.x + b.width <= first.x || b.y >= first.y) continue
      if (b.y < first.y - 1.5 * depth) above = Math.max(above, b.y + b.height)
      else below = Math.min(below, b.y)
    }
    if (below - above > depth && below < first.y) rowEdges[0] = (above + below) / 2
  }
  const measured: PageAnalysis = { ...plan, left: first.x, top: rowEdges[0]!, rows: rows * 2, rowEdges, columnEdges,
    pitchX: first.width / columns, pitchY: (rowEdges[rows * 2]! - rowEdges[0]!) / (rows * 2),
    slots: ('H'.repeat(columns) + 'P'.repeat(columns)).repeat(rows) }
  if (compositionIssue(measured, page.width, page.height)) return
  const occupied = new Uint8Array(rows * (columns + 1))
  for (const b of content) {
    if (b.x >= right || b.x + b.width <= first.x || b.y >= rowEdges[rows * 2]! || b.y + b.height <= measured.top) continue
    const r = rowAt(measured, b.y)
    const c = trackAt(columnEdges, b.x)
    if (r < 0 || b.y + b.height > rowEdges[r + 1]! || c < 0 || b.x + b.width > (r % 2 ? columnEdges[c + 1]! : right)) return
    occupied[Math.floor(r / 2) * (columns + 1) + (r % 2 ? c + 1 : 0)] = 1
  }
  if (!occupied.includes(0)) return measured
}

/** PDF rules provide physical table boundaries, including changes of row height. */
export function measureRuledTable(page: ImportedPage, plan: PageAnalysis): PageAnalysis | undefined {
  const { columns, rows, pitchX, pitchY, left, top, fields, order } = plan
  if (!(pitchY > 0 && pitchX > pitchY && top >= 0 && left >= 0 && Number.isSafeInteger(columns) && columns > 0 &&
      Number.isSafeInteger(rows) && rows >= 3 && columns * pitchX + left <= page.width && rows * pitchY + top <= page.height)) return
  if (plan.rowColumns || plan.rowEdges || plan.columnEdges) return
  if (columns > 1 && order === 'row' && /^P+$/.test(plan.slots) && plan.slots.length === columns * rows) {
    const table = measureBandedTable(page, plan)
    if (table) return table
  }
  if (columns > 1 && fields.some(f => f.kind === 'image')) return
  const proposed = plan.slots
  const rules = new Map<number, [number, number][]>()
  const bottom = top + rows * pitchY
  const right = left + columns * pitchX
  function visit(list: ElementDef[], matrix: Matrix) {
    for (const e of list) {
      const m = transform(matrix, e)
      if (e.type === 'frame' && e.elements) visit(e.elements, m)
      if (e.type !== 'path' && e.type !== 'line' && e.type !== 'rectangle') continue
      if (e.type === 'path' && (e.compositionText || e.pdfSourceVector?.textRun)) continue
      if (m[1] !== 0 || m[2] !== 0 || Math.abs(e.height * m[3]) >= pitchY / 2) continue
      const y = Math.round((m[5] + m[3] * e.height / 2) * 100) / 100
      if (y < top || y > bottom) continue
      const end = m[4] + e.width * m[0]
      const x1 = Math.min(m[4], end), x2 = Math.max(m[4], end)
      if (x2 <= left || x1 >= right || x1 === x2) continue
      const segments = rules.get(y)
      if (segments) segments.push([x1, x2])
      else rules.set(y, [[x1, x2]])
    }
  }
  visit(page.elements, identity)
  const edges: number[] = []
  const columnsByRow: number[][] = []
  for (const [y, segments] of rules) {
    segments.sort((a, b) => a[0] - b[0])
    let end = -Infinity
    let width = 0
    const starts = []
    for (const [a, b] of segments) {
      if (a - end > 0.01) starts.push(a)
      width += Math.max(0, b - Math.max(a, end))
      end = Math.max(end, b)
    }
    if (width * 2 < columns * pitchX) continue
    edges.push(y)
    if (starts.length === columns) columnsByRow.push(starts)
  }
  if (edges.length < 3 || edges.length * 2 < rows) return
  edges.sort((a, b) => a - b)
  const marks = compositionMarks(page)
  if (columns > 1) {
    // Parallel rules must confirm both lattice directions. Infer occupancy
    // from the text in each cell, independent of generated string lengths.
    if (columnsByRow.length * 2 < rows) return
    const starts = columnsByRow[0]!
    const step = (starts[columns - 1]! - starts[0]!) / (columns - 1)
    if (step <= 0 || starts[0]! < 0 || starts[0]! + columns * step > page.width) return
    for (const row of columnsByRow) {
      for (let i = 0; i < columns; i++) if (Math.abs(row[i]! - starts[0]! - i * step) > 0.01) return
    }
    for (const y of edges) {
      const distance = (y - top) / pitchY
      if (Math.abs(distance - Math.round(distance)) > 0.01) return
    }
    const sizes = new Map<number, number[]>()
    let maximum = 0
    for (const mark of marks) {
      const col = Math.floor((mark.x - starts[0]!) / step)
      const row = Math.floor((mark.y - top) / pitchY)
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue
      if (mark.kind !== 'text') return
      const key = row * columns + col
      const list = sizes.get(key)
      if (list) list.push(mark.size)
      else sizes.set(key, [mark.size])
    }
    let details = 0
    for (const list of sizes.values()) {
      if (list.length < 2) continue
      details++
      for (const size of list) maximum = Math.max(maximum, size)
    }
    if (details * 2 <= columns * rows) return
    const cells = new Array<string>(columns * rows).fill('.')
    for (const [key, list] of sizes) {
      if (list.length >= 2) cells[key] = 'P'
      else if (list[0]! > maximum || (key < columns && proposed.slice(0, columns) === 'H'.repeat(columns))) cells[key] = 'H'
      else return
    }
    return { columns, rows, left: starts[0]!, top, pitchX: step, pitchY, fields, order, slots: cells.join('') }
  }
  if (order !== 'row' || !fields.some(f => f.kind === 'text')) return
  const heading = new Set<string>()
  const slots: string[] = []
  const content = marks.filter(m => m.x >= left && m.x < right && m.y >= top && m.y < bottom)
    .sort((a, b) => a.y - b.y)
  // Dividers inside a picture card need not separate records. Check
  // distinct proposed rows so stacked pictures only count once.
  if (fields.some(f => f.kind === 'image')) {
    const pictured = new Set<number>()
    for (const m of content) if (m.kind === 'image') pictured.add(Math.floor((m.y - top) / pitchY))
    if (pictured.size * 2 > rows) return
  }
  // Double rules and the inner edge of an outer border are not rows.
  // Preserve occupied narrow intervals and explicitly proposed empty rows.
  const boundaries = [top, ...edges.filter(y => y > top && y < bottom), bottom]
  const cuts = [top]
  let smallest = Infinity
  for (const mark of content) if (mark.kind === 'text') smallest = Math.min(smallest, mark.size)
  if (smallest === Infinity) return
  let position = 0
  for (let i = 1; i < boundaries.length; i++) {
    const y = boundaries[i]!
    const prev = boundaries[i - 1]!
    const start = position
    while (position < content.length && content[position]!.y < y) position++
    if (position === start && y - prev < smallest &&
        !(boundaries.length === proposed.length + 1 && proposed[i - 1] === '.')) {
      if (y === bottom) cuts[cuts.length - 1] = bottom
    } else cuts.push(y)
  }
  const aligned = proposed.length === cuts.length - 1
  let cursor = 0
  let details = 0
  for (let i = 1; i < cuts.length; i++) {
    const start = cursor
    while (cursor < content.length && content[cursor]!.y < cuts[i]!) cursor++
    if (cursor === start) {
      slots.push('.')
      continue
    }
    // Row height alone cannot distinguish wrapped data from a heading.
    // With a changed row count, match repeated labels to the opening header.
    const labels = new Set<string>()
    let textCount = 0
    for (let j = start; j < cursor; j++) {
      const m = content[j]!
      if (m.kind !== 'text') continue
      labels.add(m.value)
      textCount++
    }
    if (i === 1 && proposed[0] === 'H') for (const label of labels) heading.add(label)
    let shared = 0
    for (const label of labels) if (heading.has(label)) shared++
    const isHeader = aligned ? proposed[i - 1] === 'H' :
      (i === 1 && proposed[0] === 'H') || (shared >= 2 && shared * 2 > Math.max(heading.size, labels.size))
    slots.push(isHeader ? 'H' : 'P')
    if (!isHeader && textCount > 1) details++
  }
  if (details * 2 <= slots.length) return
  return { columns, rows: slots.length, left, top, pitchX, pitchY: (cuts[cuts.length - 1]! - top) / slots.length,
    fields, order, slots: slots.join(''), rowEdges: cuts }
}

function rowAt(plan: PageAnalysis, y: number): number {
  const edges = plan.rowEdges
  if (!edges) return Math.floor((y - plan.top) / plan.pitchY)
  return trackAt(edges, y)
}

function trackAt(edges: number[], y: number): number {
  let lo = 0, hi = edges.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (edges[mid]! <= y) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

export interface PageExtraction {
  master: GridMaster
  slots: number[]
  records: PageRecord[]
  furniture: PageRecord
  designs: PageComposition['designs']
  images: PageComposition['images']
  fields: PageField[]
}

// Consecutive heading cells on one physical track form a single wide
// heading. A stack of full heading tracks forms one table header.
function headingGroups(plan: PageAnalysis) {
  const { columns, rows, order, slots } = plan
  const stride = order === 'row' ? columns : rows
  const anchor = new Map<number, number>()
  const spans = new Map<number, { rowSpan: number; columnSpan: number }>()
  let previousFull = -1
  for (let i = 0; i < slots.length;) {
    const id = order === 'row' ? i : i % rows * columns + Math.floor(i / rows)
    if (slots[id] !== 'H') { previousFull = -1; i++; continue }
    const limit = i + stride - i % stride
    let end = i + 1
    while (end < limit && slots[order === 'row' ? end : end % rows * columns + Math.floor(end / rows)] === 'H') end++
    const full = end - i === stride
    const key = full && previousFull >= 0 ? previousFull : id
    const span = spans.get(key)
    if (span) {
      if (order === 'row') span.rowSpan++
      else span.columnSpan++
    } else {
      spans.set(key, { rowSpan: order === 'column' ? end - i : 1, columnSpan: order === 'row' ? end - i : 1 })
    }
    previousFull = full ? key : -1
    for (; i < end; i++) anchor.set(order === 'row' ? i : i % rows * columns + Math.floor(i / rows), key)
  }
  return { anchor, spans }
}

export function compositionIssue(analysis: PageAnalysis, width: number, height: number): string | undefined {
  const { left, top, columns, rows, slots, pitchX, pitchY, order, fields } = analysis
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || columns < 1 || rows < 1 ||
      slots.length !== columns * rows || !/^[PH.]+$/.test(slots) || !slots.includes('P') ||
      (order !== 'row' && order !== 'column')) return 'Invalid composition grid count, order or slots'
  const counts = analysis.rowColumns
  if (counts && (counts.length !== rows || order !== 'row' || counts.some((n, i) => {
    if (!Number.isSafeInteger(n) || n < 1 || n > columns) return true
    const row = slots.slice(i * columns, (i + 1) * columns)
    const used = row.lastIndexOf('P') + 1
    return used === 0 || used > n || (i + 1 < rows && used !== n) || !/^P+\.*$/.test(row)
  }))) return 'Invalid photographic row widths'
  const cuts = analysis.columnEdges
  if (cuts && (counts || cuts.length !== columns + 1 || cuts[0] !== left || cuts[columns]! > width ||
      Math.abs(cuts[columns]! - left - columns * pitchX) > 1e-7 ||
      cuts.some((cut, i) => !Number.isFinite(cut) || (i > 0 && cut <= cuts[i - 1]!)))) return 'Invalid table column boundaries'
  const edges = analysis.rowEdges
  if (edges && (edges.length !== rows + 1 || edges[0] !== top || edges[rows]! > height ||
      edges.some((edge, i) => !Number.isFinite(edge) || (i > 0 && edge <= edges[i - 1]!)))) return 'Invalid table row boundaries'
  if (![left, top, pitchX, pitchY].every(Number.isFinite) || pitchX <= 0 || pitchY <= 0 ||
      left < 0 || top < 0 || width - left - columns * pitchX < 0 || (!edges && height - top - rows * pitchY < 0)) {
    return 'Invalid composition grid bounds'
  }
  for (const field of fields) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field.name) || (field.kind !== 'text' && field.kind !== 'image') ||
        !(field.x >= 0 && field.x <= 1 && field.y >= 0 && field.y <= 1)) return 'Invalid composition field'
  }
  const { anchor } = headingGroups(analysis)
  let heading = false
  for (let i = 0; i < slots.length; i++) {
    const id = order === 'row' ? i : i % rows * columns + Math.floor(i / rows)
    const item = slots[id]
    if (item === 'H' && anchor.get(id) !== id) continue
    if (item === '.') continue
    if (item === 'H' && heading) return 'Consecutive heading cells have no records'
    heading = item === 'H'
  }
  if (heading) return 'The last heading has no records'
}

export function emptyCompositionSlots(page: PageEvidence): number[] {
  const { columns, rows, slots, pitchX, left } = page.analysis
  const { anchor } = headingGroups(page.analysis)
  const occupied = new Uint8Array(slots.length)
  function visit(x: number, y: number) {
    const row = rowAt(page.analysis, y)
    const count = page.analysis.rowColumns?.[row] ?? columns
    const width = count === columns ? pitchX : pitchX * columns / count
    const col = page.analysis.columnEdges ? trackAt(page.analysis.columnEdges, x) : Math.floor((x - left) / width)
    if (col >= 0 && col < count && row >= 0 && row < rows) occupied[anchor.get(row * columns + col) ?? row * columns + col] = 1
  }
  for (const { x, y } of page.marks) visit(x, y)
  for (let i = 0; i < page.artwork.length; i += 2) visit(page.artwork[i]!, page.artwork[i + 1]!)
  const empty: number[] = []
  if (page.marks.length || page.artwork.length || slots.length !== 1) {
    for (let i = 0; i < slots.length; i++) if (!occupied[i] && slots[i] !== '.' && (anchor.get(i) ?? i) === i) empty.push(i)
  }
  return empty
}

type SourcePage = Pick<ImportedPage, 'width' | 'height' | 'elements' | 'styles' | 'images'>
type Cell = { x: number; y: number; width: number; height: number }

export function extractCompositionPage(page: ImportedPage, analysis: PageAnalysis, prefix: string): PageExtraction {
  const counts = analysis.rowColumns
  if (!counts) return extractCells(page, analysis, prefix)
  const issue = compositionIssue(analysis, page.width, page.height)
  if (issue) throw new Error(issue)
  const { left, top, pitchX, pitchY, columns, rowEdges, slots } = analysis
  // Merge the row boundaries into one weighted grid. Each card spans the
  // constituent tracks, so pagination and edits use the ordinary grid engine.
  const cuts = new Set<number>([0, 1])
  for (const n of counts) for (let i = 1; i < n; i++) cuts.add(i / n)
  const edges = Array.from(cuts).sort((a, b) => a - b)
  const indices = new Map(edges.map((value, i) => [value, i]))
  const cells: Cell[] = []
  const positions: number[] = []
  const spans: number[] = []
  for (const [r, count] of counts.entries()) {
    const y = rowEdges ? rowEdges[r]! : top + r * pitchY
    const height = rowEdges ? rowEdges[r + 1]! - y : pitchY
    const width = pitchX * columns / count
    for (let c = 0; c < count && slots[r * columns + c] === 'P'; c++) {
      cells.push({ x: left + c * width, y, width, height })
      const start = indices.get(c / count)!
      positions.push(r * (edges.length - 1) + start)
      spans.push(indices.get((c + 1) / count)! - start)
    }
  }
  const result = extractCells(page, analysis, prefix, cells)
  delete result.master.reserved
  result.master.columns = edges.length - 1
  result.master.columnWeights = edges.slice(1).map((edge, i) => edge - edges[i]!)
  result.slots = positions
  for (const [i, span] of spans.entries()) if (span > 1) result.records[i]!.placement = { columnSpan: span }
  return result
}

export function extractCells(page: SourcePage, analysis: PageAnalysis, prefix: string, cells?: Cell[],
  direct?: ReadonlyMap<ElementDef, { name: string; group: number; order: number; part?: number; count?: number }>): PageExtraction {
  const issue = compositionIssue(analysis, page.width, page.height)
  if (issue) throw new Error(issue)
  const { left, top, columns, rows, slots, pitchX, pitchY, order, fields } = analysis
  const right = page.width - left - columns * pitchX
  const edges = analysis.rowEdges
  const bottom = page.height - (edges ? edges[rows]! : top + rows * pitchY)
  const master: GridMaster = { width: page.width, height: page.height, margins: { left, top, right, bottom }, rows, columns, order }
  const cuts = analysis.columnEdges
  if (cuts) master.columnWeights = cuts.slice(1).map((cut, i) => cut - cuts[i]!)
  if (edges) master.rowWeights = edges.slice(1).map((edge, i) => edge - edges[i]!)
  const { anchor, spans } = headingGroups(analysis)
  // A run of unused slots before a heading that starts the next track
  // belongs to pagination. Interior holes within a track are fixed slots.
  const reserved = []
  const stride = order === 'row' ? columns : rows
  const step = order === 'row' ? 1 : columns
  let last = -1
  for (let i = 0; i < slots.length; i++) {
    const id = order === 'row' ? i : (i % rows) * columns + Math.floor(i / rows)
    if (slots[id] === '.') continue
    const previousId = order === 'row' ? last : (last % rows) * columns + Math.floor(last / rows)
    const trackStart = i - i % stride
    // A heading at the end of a track spans its unused tail. Intervening
    // empty tracks stay reserved even when the next record is a detail.
    let firstHole = last + 1
    if (last >= 0 && last < trackStart) {
      if (slots[previousId] === 'H') firstHole = last - last % stride + stride
      else if (slots[id] === 'H' && last >= trackStart - stride) firstHole = trackStart
    }
    for (let hole = firstHole; hole < i; hole++) {
      reserved.push(order === 'row'
        ? { row: Math.floor(hole / columns), column: hole % columns }
        : { row: hole % rows, column: Math.floor(hole / rows) })
    }
    last = i
  }
  if (reserved.length) master.reserved = reserved
  const designs: PageComposition['designs'] = {}
  const records: PageRecord[] = []
  const positions: number[] = []
  const sequence = new Map<ElementDef, number>()
  let ordinal = 0
  const locations = new Map<ElementDef, Mark>()
  function split(elements: ElementDef[], matrix: Matrix, clip?: Bounds): Map<number, ElementDef[]> {
    const parts = new Map<number, ElementDef[]>()
    let index = 0
    function put(id: number, e: ElementDef): void {
      sequence.set(e, index)
      const list = parts.get(id)
      if (list) list.push(e)
      else parts.set(id, [e])
    }
    for (const e of elements) {
      index = ordinal++
      const m = transform(matrix, e)
      if (e.type === 'frame' && e.elements) {
        const groups = split(e.elements, m, childClip(e, m, clip))
        if (groups.size <= 1) {
          for (const [id, children] of groups) put(id, { ...e, elements: children })
          continue
        }
        // A shared frame paints its decoration once. Its children keep the
        // clip and group semantics, without duplicating the background.
        const { border, mode, backcolor, ...group } = e
        if (border || mode === 'opaque') put(-1, { ...e, elements: [] })
        for (const [id, children] of groups) put(id, { ...group, elements: children })
        continue
      }
      const line = cuts && ruleSegment(e, m)
      const segment = line && clip ? intersect(line, clip) : line
      if (segment && (segment.width < 0 || segment.height < 0)) {
        put(-1, e)
        continue
      }
      const xy = segment ? [segment.x + segment.width / 2, segment.y + segment.height / 2] as const : markCentre(e, m, clip)
      if (!xy) {
        put(-1, e)
        continue
      }
      const [x, y] = xy
      const col = cuts ? trackAt(cuts, x) : Math.floor((x - left) / pitchX)
      const row = rowAt(analysis, y)
      const id = row * columns + col
      if (segment && cuts && edges && row >= 0 && row < rows) {
        // Full-width rules belong to the spanning heading. Column
        // dividers are page furniture, independent of the adjacent data.
        if (row > 0 && y === edges[row] && segment.height === 0 && spans.get(id - columns - col)?.columnSpan === columns &&
            Math.abs(segment.x - left) <= ruleTolerance && Math.abs(segment.width - columns * pitchX) <= ruleTolerance) {
          put(id - columns - col, e)
          continue
        }
        if (!segment.width && segment.height >= (edges[row + 1]! - edges[row]!) / 3 &&
            cuts.some((cut, i) => i > 0 && i < columns && Math.abs(cut - x) <= ruleTolerance)) {
          put(-1, e)
          continue
        }
      }
      const item = mark(e, x, y)
      if (item) locations.set(e, item)
      if (cells) {
        const owner = cells.findIndex(cell => x >= cell.x && x < cell.x + cell.width && y >= cell.y && y < cell.y + cell.height)
        put(owner, e)
      } else put(col >= 0 && col < columns && row >= 0 && row < rows && slots[id] !== '.' ? (anchor.get(id) ?? id) : -1, e)
    }
    return parts
  }
  const parts = split(page.elements, identity)
  const frequencies = fields.length ? imageFrequencies(page.images, locations.values()) : undefined
  function build(id: number): PageRecord {
    const key = prefix + '_' + id
    const cell = cells?.[id]
    const column = id % columns
    const x = cell ? cell.x : id < 0 ? 0 : cuts ? cuts[column]! : left + column * pitchX
    const cellWidth = cell ? cell.width : cuts && id >= 0 ? cuts[column + 1]! - x : pitchX
    const row = Math.floor(id / columns)
    const y = cell ? cell.y : id < 0 ? 0 : edges ? edges[row]! : top + row * pitchY
    const cellHeight = cell ? cell.height : edges && id >= 0 ? edges[row + 1]! - y : pitchY
    const record: PageRecord = { design: key, values: {} }
    if (!cells && slots[id] === 'H') {
      record.heading = true
      const span = spans.get(id)!
      const start = order === 'row' ? id % columns : Math.floor(id / columns)
      const length = order === 'row' ? span.columnSpan : span.rowSpan
      let extent = length
      while (start + extent < stride && slots[id + extent * step] === '.') extent++
      if (start + extent === stride) {
        if (order === 'row') span.columnSpan = extent
        else span.rowSpan = extent
      }
      if (span.columnSpan > 1 || span.rowSpan > 1) record.placement = span
    }
    const elements = parts.get(id) ?? []
    if (!elements.length && id >= 0 && page.elements.length) throw new Error('Empty declared slot ' + id)
    const indices: number[] = []
    const design: PageDesign = { elements: [], fields: {}, styles: page.styles, paint: { source: prefix, indices } }
    const marks: CellMark[] = []
    const retained: { name: string; group: number; order: number; path: string; part?: number; count?: number; value: string }[] = []
    function attach(list: ElementDef[], parent: string): void {
      for (let i = 0; i < list.length; i++) {
        const e = list[i]!
        indices.push(sequence.get(e)!)
        const path = parent + i
        if (e.type === 'frame' && e.elements) attach(e.elements, path + '.')
        else {
          const f = locations.get(e)
          if (!f) continue
          const role = direct?.get(e)
          if (role) retained.push({ ...role, path, value: f.value })
          marks.push({ path, kind: f.kind, value: f.value, height: f.size / cellHeight,
            x: (f.x - x) / cellWidth, y: (f.y - y) / cellHeight })
        }
      }
    }
    attach(elements, '')
    const bound = direct ? new Map<string, string>() :
      id < 0 || record.heading || !frequencies ? undefined : bindCellFields(marks, fields, frequencies)
    if (direct) {
      design.directFields = true
      const totals = new Map<string, number>()
      retained.sort((a, b) => a.group - b.group || a.order - b.order || a.name.localeCompare(b.name) || (a.part ?? 0) - (b.part ?? 0))
      for (let index = 0; index < retained.length;) {
        const { name, group, order, count = 1 } = retained[index]!
        const n = (totals.get(name) ?? 0) + 1
        totals.set(name, n)
        const key = n === 1 ? name : name + '_' + n
        if (count === 1) {
          bound!.set(retained[index++]!.path, key)
          continue
        }
        const paths: string[] = [], pieces: string[] = []
        for (let part = 0; part < count; part++) {
          const run = retained[index++]
          if (run?.group !== group || run.order !== order || run.name !== name || run.part !== part) {
            throw new Error('Area splits a text field: ' + name)
          }
          bound!.set(run.path, key)
          paths.push(run.path)
          pieces.push(run.value)
        }
        record.groupedText = true
        const groups = design.textGroups ??= Object.create(null)
        groups[key] = { paths, pieces }
      }
    }
    const reservedNames = new Set(bound?.values())
    if (bound) for (const field of fields) reservedNames.add(field.name)
    const counts = { text: 0, image: 0 }
    for (const mark of marks) {
      const { kind, path, value } = mark
      let name = bound?.get(path)
      if (name === undefined) {
        do {
          const n = ++counts[kind]
          name = n === 1 ? kind : kind + '_' + n
        } while (reservedNames.has(name))
      }
      design.fields[path] = name
      record.values[name] = design.textGroups?.[name]?.pieces.join('') ?? value
    }
    for (const e of elements) design.elements.push({ ...e, x: e.x - x, y: e.y - y })
    designs[key] = design
    return record
  }
  for (let i = 0; i < (cells?.length ?? slots.length); i++) {
    const id = cells || order === 'row' ? i : (i % rows) * columns + Math.floor(i / rows)
    if (cells || (slots[id] !== '.' && (anchor.get(id) ?? id) === id)) {
      records.push(build(id))
      positions.push(id)
    }
  }
  return { master, slots: positions, records, furniture: build(-1), designs, images: page.images, fields }
}

function masterIdentity(m: GridMaster): string {
  const { left, right, top, bottom } = m.margins ?? {}
  return JSON.stringify([m.width, m.height, m.rows, m.columns, m.order, m.direction, left, right, top, bottom,
    m.columnGap, m.rowGap, m.columnWeights, m.rowWeights, m.reserved])
}

type Observation = Pick<PageExtraction, 'master' | 'slots' | 'records' | 'furniture'>

/** Fit discrete policies only when every observed placement is explained. */
export function inferPageSection(pages: Observation[], name: string, first: number): { pattern: PagePattern; section: PageSection } {
  const match = matchPageSection(pages, name, first)
  if (!match) throw new Error('No pagination rule matches the observed slots')
  return match
}

export function matchPageSection(pages: Observation[], name: string, first: number): { pattern: PagePattern; section: PageSection } | undefined {
  if (!pages.length) throw new Error('No observations for pattern')
  const master = pages[0]!.master
  const records: PageRecord[] = []
  const section: PageSection = { pattern: name, records, furniture: [] }
  const observed = new Map<number, GridMaster>()
  const gaps: { index: number; available: number; span: number }[] = []
  let last: string | undefined
  let repeat = false
  const stride = master.order === 'column' ? master.rows : master.columns
  let limit = stride
  let observedLimit = stride
  let singleHeading = false
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!
    const side = (first + i) % 2
    const previous = observed.get(side)
    if (previous && masterIdentity(previous) !== masterIdentity(page.master)) throw new Error('Inconsistent page master')
    observed.set(side, page.master)
    section.furniture.push(page.furniture)
    for (let j = 0; j < page.records.length; j++) {
      const record = page.records[j]!
      if (record.heading) {
        const value = JSON.stringify(record.values, Object.keys(record.values).sort())
        if (j === 0 && value === last && Object.keys(record.values).length) {
          repeat = true
          continue
        }
        last = value
        const spanning = !!(record.placement?.columnSpan || record.placement?.rowSpan)
        if (!spanning) singleHeading = true
        if (stride > 1) {
          // A spanning heading links the first detail by page. The remaining
          // details must stay on that first detail's track.
          const origin = spanning ? j + 1 : j
          const slot = page.slots[origin]!
          const track = master.order === 'column' ? slot % master.columns : Math.floor(slot / master.columns)
          let k = origin + 1
          for (; k < page.slots.length && !page.records[k]!.heading; k++) {
            const next = page.slots[k]!
            if ((master.order === 'column' ? next % master.columns : Math.floor(next / master.columns)) !== track) break
          }
          // A short group is evidence for a preferred count. Only a group
          // actually wrapping onto another track gives an upper bound.
          if (page.master.reserved) observedLimit = Math.min(observedLimit, k - j)
          if (k < page.slots.length && !page.records[k]!.heading) limit = Math.min(limit, k - j)
        }
        if (j > 0) {
          const previousSlot = page.slots[j - 1]!
          const slot = page.slots[j]!
          const vertical = master.order === 'column'
          const from = vertical ? previousSlot % master.columns : Math.floor(previousSlot / master.columns)
          const to = vertical ? slot % master.columns : Math.floor(slot / master.columns)
          const used = (vertical ? Math.floor(previousSlot / master.columns) : previousSlot % master.columns) + 1
          if (to === from + 1 && used < stride) {
            const span = (vertical ? record.placement?.rowSpan : record.placement?.columnSpan) ?? 1
            gaps.push({ index: records.length, available: stride - used, span: span === 'all' ? stride : span })
          }
        }
      }
      records.push(record)
    }
  }
  if (last === undefined) limit = 1
  else if (stride === 1 || !singleHeading) limit = 2
  const preferred = stride === 1 ? limit - 1 : Math.min(observedLimit, limit) - 1
  for (let rank = limit; rank > 0; rank--) {
    const keep = rank === limit ? preferred : rank > preferred ? rank : rank - 1
    // Infer a forced break only if this particular keep policy would let
    // the heading fit on the previous track. Spanning headings keep by page.
    const candidate = gaps.length ? records.slice() : records
    for (const { index, available, span } of gaps) {
      let needed = span
      if (span === 1) {
        while (needed <= keep && index + needed < records.length && !records[index + needed]!.heading) needed++
      }
      if (needed <= available) {
        const heading = records[index]!
        candidate[index] = { ...heading, placement: { ...heading.placement, breakBefore: 'track' } }
      }
    }
    for (const spacing of ['compact', 'holes', 'facing', 'facing-left'] as const) {
      const pattern: PagePattern = { master, left: observed.get(0), right: observed.get(1), keep, repeat, spacing }
      const actual = paginateSection(pattern, candidate, first)
      if (actual.length !== pages.length) continue
      let matches = true
      for (let i = 0; i < pages.length && matches; i++) {
        const p = pages[i]!
        const placed = actual[i]!.items
        if (p.slots.length !== placed.length) { matches = false; break }
        for (let j = 0; j < placed.length; j++) {
          const item = placed[j]!
          if (item.row * p.master.columns + item.column !== p.slots[j] ||
              item.record.heading !== p.records[j]!.heading ||
              (!item.repeated && records[item.index] !== p.records[j])) { matches = false; break }
        }
      }
      if (!matches) continue
      // Continued headings share data, but the artwork and paint order
      // belong to the individual sheet on which they were observed.
      if (repeat) {
        for (let i = 1; i < pages.length; i++) {
          const item = actual[i]!.items[0]
          if (!item?.repeated) continue
          const design = pages[i]!.records[0]!.design
          const heading = candidate[item.index]!
          if (design === heading.design) continue
          if (item.record === heading) candidate[item.index] = { ...heading, repeatDesigns: {} }
          candidate[item.index]!.repeatDesigns![i] = design
        }
      }
      return { pattern, section: { ...section, records: candidate } }
    }
  }
  return undefined
}

export interface PageEvidence {
  analysis: PageAnalysis
  width: number
  height: number
  artwork: Float64Array
  marks: readonly Pick<Mark, 'x' | 'y' | 'kind'>[]
}

// Image centres repeat at a fixed offset within a photographic grid.
// Count each cell once per proposed origin, even for superposed images.
function alignPictureColumns(page: PageEvidence): PageEvidence {
  const { analysis, marks } = page
  const { fields, pitchX, pitchY, columns, rows, left, top } = analysis
  const pictures = fields.filter(field => field.kind === 'image')
  if (pictures.length !== 1 || columns < 2) return page
  const offset = pictures[0]!.x
  const cells = new Set<number>()
  const votes = new Map<number, Set<number>>()
  for (const mark of marks) {
    if (mark.kind !== 'image') continue
    // Choose the nearest proposed picture centre, including candidates
    // beyond the original page margins. The field offset is approximate.
    const column = Math.round((mark.x - left) / pitchX - offset)
    const row = Math.floor((mark.y - top) / pitchY)
    if (column < 0 || column >= columns || row < 0 || row >= rows) continue
    const cell = row * columns + column
    cells.add(cell)
    // Use the same hundredth-point precision as the evidence sent for inference.
    const origin = Math.round((mark.x - (column + offset) * pitchX) * 100) / 100
    if (origin < 0 || origin + columns * pitchX > page.width) continue
    let support = votes.get(origin)
    if (!support) { support = new Set(); votes.set(origin, support) }
    support.add(cell)
  }
  let best: number | undefined
  for (const [origin, support] of votes) {
    if (support.size * 2 <= cells.size) continue
    const first = support.values().next().value!
    let multipleColumns = false
    for (const cell of support) if (cell % columns !== first % columns) { multipleColumns = true; break }
    if (!multipleColumns) continue
    if (best !== undefined) return page
    best = origin
  }
  if (best === undefined || best === left) return page
  const width = columns * pitchX
  for (const mark of marks) {
    if (mark.y < top || mark.y >= top + rows * pitchY) continue
    if (mark.x >= left && mark.x < left + width && (mark.x < best || mark.x >= best + width)) return page
  }
  for (let i = 0; i < page.artwork.length; i += 2) {
    const x = page.artwork[i]!, y = page.artwork[i + 1]!
    if (y >= top && y < top + rows * pitchY && x >= left && x < left + width && (x < best || x >= best + width)) return page
  }
  return { ...page, analysis: { ...analysis, left: best } }
}

/** Locate a common horizontal cut between rows using the observed mark centres. */
function rowOrigin(pages: PageEvidence[], start: number, rows: number): number {
  const step = pages[0]!.analysis.pitchY
  const phases: number[] = []
  for (const { analysis, marks } of pages) {
    const right = analysis.left + analysis.columns * analysis.pitchX
    for (const mark of marks) {
      if (mark.x < analysis.left || mark.x >= right || mark.y < start || mark.y > start + step * (rows + 1 / 3)) continue
      phases.push((mark.y - start) % step)
    }
  }
  phases.sort((a, b) => a - b)
  let gap = phases.length ? phases[0]! + step - phases[phases.length - 1]! : 0
  let top = start
  for (let i = 1; i < phases.length; i++) {
    const a = phases[i - 1]!, b = phases[i]!
    const offset = (a + b) / 2
    if (offset > step / 3 || start + offset + rows * step > pages[0]!.height) break
    if (b - a > gap) { gap = b - a; top = start + offset }
  }
  return top
}

function pictureCells(page: PageEvidence, top: number, rows: number): string {
  const { left, columns, pitchX, pitchY } = page.analysis
  const cells = new Array<string>(rows * columns).fill('.')
  for (const mark of page.marks) {
    const col = Math.floor((mark.x - left) / pitchX)
    const row = Math.floor((mark.y - top) / pitchY)
    if (col < 0 || row < 0 || col >= columns || row >= rows) continue
    const index = row * columns + col
    if (mark.kind === 'image') cells[index] = 'P'
    else if (cells[index] === '.') cells[index] = 'H'
  }
  for (let i = 0; i < page.artwork.length; i += 2) {
    const col = Math.floor((page.artwork[i]! - left) / pitchX)
    const row = Math.floor((page.artwork[i + 1]! - top) / pitchY)
    if (col < 0 || col >= columns || row < 0 || row >= rows) continue
    const index = row * columns + col
    if (page.analysis.slots[index] === 'P' && cells[index] === '.') cells[index] = 'P'
  }
  return cells.join('')
}

// A heading prediction may cover a captioned photograph. Require the same
// two-dimensional image position in an independently proposed detail cell.
function matchesDetailPhoto(page: PageEvidence, top: number, slot: number): boolean {
  const { left, columns, pitchX, pitchY, slots } = page.analysis
  const pictures = new Set<string>()
  const details = new Set<string>()
  let caption = false
  for (const mark of page.marks) {
    const column = Math.floor((mark.x - left) / pitchX)
    const row = Math.floor((mark.y - top) / pitchY)
    if (column < 0 || column >= columns || row < 0) continue
    const index = row * columns + column
    if (mark.kind === 'text') {
      if (index === slot) caption = true
    } else if (index === slot || slots[index] === 'P') {
      const key = (mark.x - column * pitchX).toFixed(2) + ',' + (mark.y - row * pitchY).toFixed(2)
      if (index === slot) pictures.add(key)
      else details.add(key)
    }
  }
  if (caption) for (const key of pictures) if (details.has(key)) return true
  return false
}

/**
 * Fit adjacent photographic grids only when the proposed headings and
 * picture/text distinction are independently witnessed by complete pages.
 * Several overlapping images can describe one record.
 */
export function reconcilePageAnalyses(input: readonly PageEvidence[]): PageAnalysis[] {
  const output = input.map(p => p.analysis)
  for (let i = 0; i < input.length;) {
    const first = input[i]!
    const base = first.analysis
    let end = i + 1
    let rows = base.rows
    let start = base.top
    let latest = base.top
    while (end < input.length) {
      const page = input[end]!
      const next = page.analysis
      if (next.columnEdges || base.columnEdges || next.rowColumns || base.rowColumns || next.rowEdges || base.rowEdges || page.width !== first.width || page.height !== first.height ||
          next.order !== base.order || next.columns !== base.columns || next.pitchX !== base.pitchX ||
          next.pitchY !== base.pitchY || Math.max(latest, next.top) - Math.min(start, next.top) > base.pitchY / 2) break
      start = Math.min(start, next.top)
      latest = Math.max(latest, next.top)
      rows = Math.max(rows, next.rows)
      end++
    }
    const neighbours = input.slice(i, end)
    if (neighbours.length > 1 && rows > 1 && neighbours.every(p => p.analysis.fields.some(f => f.kind === 'image'))) {
      const group = neighbours.map(alignPictureColumns)
      const top = rowOrigin(group, start, rows)
      const cells = group.map(p => pictureCells(p, top, rows))
      let confirmed = 0
      let consistent = true
      for (let j = 0; j < group.length; j++) {
        const observed = cells[j]!
        const proposed = group[j]!.analysis.slots.padEnd(observed.length, '.')
        if (observed === proposed && proposed.includes('H')) confirmed++
        // A text-only product cannot be reclassified as a category heading.
        const candidate = { ...group[j]!.analysis, slots: observed, rows, top }
        if (compositionIssue(candidate, group[j]!.width, group[j]!.height)) consistent = false
        for (let k = 0; k < observed.length; k++) {
          if (observed[k] === proposed[k]) continue
          if (observed[k] === 'H' || (proposed[k] === 'H' &&
              (observed[k] !== 'P' || !matchesDetailPhoto(group[j]!, top, k)))) consistent = false
        }
      }
      if (confirmed && consistent) {
        for (let j = 0; j < group.length; j++) {
          output[i + j] = { ...group[j]!.analysis, top, rows, slots: cells[j]! }
        }
      }
    }
    i = end
  }
  return output
}
