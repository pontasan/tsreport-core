import { exceeds } from './stack.js'
import { matchesPageSide, renderPlacements } from './placements.js'
import type { Margins } from '../types/template.js'
import type { RenderDocument, RenderNode } from '../types/render.js'

export interface GridArea {
  /** Physical, zero-based coordinates from the top left. */
  row: number
  column: number
  rowSpan?: number
  columnSpan?: number
}

export interface GridMaster {
  width: number
  height: number
  margins?: Partial<Margins>
  rows: number
  columns: number
  /** Positive shares of the usable row height after gaps, from top to bottom. */
  rowWeights?: readonly number[]
  /** Positive shares of the usable column width after gaps, from left to right even in RTL. */
  columnWeights?: readonly number[]
  rowGap?: number
  columnGap?: number
  /** A track is a row in row order and a column in column order. */
  order?: 'row' | 'column'
  direction?: 'ltr' | 'rtl'
  reserved?: readonly GridArea[]
}

export interface GridItem {
  /** Requested content height in points when rowSizing is content. */
  height?: number
  /** Minimum spanned width in points, including padding. Never reduces columnSpan. */
  minWidth?: number
  /** Use the named master on every page carrying this record. */
  masterName?: string
  /** 'all' occupies every physical row of the selected master. */
  rowSpan?: number | 'all'
  /** 'all' occupies every physical column of the selected master. */
  columnSpan?: number | 'all'
  /** Recto starts on an odd folio, verso on an even folio, for either binding. */
  breakBefore?: 'track' | 'page' | 'left' | 'right' | 'recto' | 'verso'
  keepWithNext?: 'track' | 'page'
  /** Ordered labels shared by each occupied track. Common positions must match. */
  trackLabels?: readonly string[]
  /** True starts a repeated heading. False ends repetition before this record. */
  repeatHeader?: boolean
}

export interface GridOptions<T> {
  rowSizing?: 'fixed' | 'content'
  /** Compact mode minimizes page count, then repeated headings, then penalties, then favors fuller earlier pages. */
  pagination?: 'auto' | 'compact'
  /** Compact mode sums nonnegative penalties for nonempty candidate pages after comparing heading copies. */
  pagePenalty?: (page: GridPage<T>, isLast: boolean) => number
  master: GridMaster | ((pageNumber: number, side: 'left' | 'right') => GridMaster)
  /** A name change starts an opening page. A required blank does not consume the opening. */
  namedMasters?: Readonly<Record<string, GridMaster | ((pageNumber: number, side: 'left' | 'right', opening: boolean) => GridMaster)>>
  first?: GridMaster
  left?: GridMaster
  right?: GridMaster
  startPageNumber?: number
  binding?: 'left' | 'right'
  item?: (record: T, index: number) => GridItem
  /** Minimum height in points at the spanned width. Recomputed when the width changes. */
  measureHeight?: (record: T, width: number, index: number) => number
}

export interface GridPlacement<T> {
  record: T
  index: number
  /** True only on a continuation copy. The source index stays unchanged. */
  repeated?: true
  row: number
  column: number
  rowSpan: number
  columnSpan: number
  x: number
  y: number
  width: number
  height: number
}

export interface GridPage<T> {
  number: number
  side: 'left' | 'right'
  master: GridMaster
  masterName?: string
  items: GridPlacement<T>[]
}

export interface GridRenderer<T> {
  /** Return nodes in cell-local coordinates. */
  content: (placement: GridPlacement<T>, page: GridPage<T>) => RenderNode[]
  background?: (page: GridPage<T>, pageCount: number) => RenderNode[]
  foreground?: (page: GridPage<T>, pageCount: number) => RenderNode[]
  clip?: boolean
  images?: RenderDocument['images']
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0
}

function mark(mask: Uint8Array, columns: number, row: number, col: number, height: number, width: number, value: number): void {
  for (let y = row; y < row + height; y++) {
    const start = y * columns + col
    mask.fill(value, start, start + width)
  }
}

function free(mask: Uint8Array, columns: number, row: number, col: number, height: number, width: number): boolean {
  for (let y = row; y < row + height; y++) {
    const start = y * columns + col
    for (let i = start; i < start + width; i++) if (mask[i]) return false
  }
  return true
}

interface GridEntry {
  index: number
  spec: GridItem
  measurements?: Record<string, number> | ((width:number)=>string | import('./report-fit.js').CellMetrics)
  measured?: { width: number, height: number }
  repeated?: true
}

interface LabelChange {
  position: number
  track: number
  previous: readonly string[] | undefined
}

// Edges include a trailing gap, so subtract one gap from any spanned interval.
function weightedEdges(weights: readonly number[], count: number, space: number, gap: number): number[] {
  if (weights.length !== count) throw new RangeError('Grid weight count must match the number of tracks')
  let sum = 0
  for (const w of weights) {
    sum += w
    if (!(w > 0) || !Number.isFinite(sum)) throw new RangeError('Grid weights must be positive and finite')
  }
  const edges = [0]
  let prefix = 0
  for (let j = 0; j < count; j++) {
    prefix += weights[j]!
    const edge = space * (prefix / sum) + (j + 1) * gap
    if (!(edge - edges[j]! > gap)) throw new RangeError('Grid cells require positive dimensions')
    edges.push(edge)
  }
  return edges
}

// Conversion, margins, pitch and gap subtraction can round an exact fit
// down by a few ULPs. Keep the physical box unchanged on both axes.
function fittingSpan(edges: number[], start: number, minimum: number, gap: number, size: number, reverse: boolean): number {
  let lo = minimum
  let hi = reverse ? start + 1 : edges.length - start
  while (lo < hi) {
    const span = Math.floor((lo + hi) / 2)
    const length = reverse ? edges[start]! - edges[start - span]! : edges[start + span]! - edges[start]!
    if (exceeds(size, length - gap, 8)) lo = span + 1
    else hi = span
  }
  return lo
}

function equalSpan(pitch: number, minimum: number, gap: number, size: number): number {
  const full = Math.floor((size + gap) / pitch)
  return Math.max(minimum, full > 0 && !exceeds(size, full * pitch - gap, 8) ? full : full + 1)
}

class GridCursor<T> {
  readonly page: GridPage<T>
  private readonly measure: GridOptions<T>['measureHeight']
  private readonly mask: Uint8Array
  private readonly across: boolean
  private readonly stride: number
  private readonly x: number
  private readonly y: number
  private readonly dx: number
  private readonly dy: number
  private readonly xs?: number[]
  private readonly ys?: number[]
  private heights?: number[]
  private bottom = Infinity
  private next = 0
  private labels?: (readonly string[] | undefined)[]
  private changes?: LabelChange[]

  constructor(options: GridOptions<T>, index: number, name?: string, opening = false, cache?: Map<string | undefined, GridMaster>) {
    const number = (options.startPageNumber ?? 1) + index
    if (!positiveInteger(number)) throw new RangeError('Invalid grid page number')
    const side = (number % 2 === 1) === (options.binding !== 'right') ? 'right' : 'left'
    let master = cache?.get(name)
    if (master === undefined) {
      if (name === undefined) {
        const selected = (index === 0 ? options.first : undefined) ?? options[side] ?? options.master
        master = typeof selected === 'function' ? selected(number, side) : selected
      } else {
        const selected = options.namedMasters![name]!
        master = typeof selected === 'function' ? selected(number, side, opening) : selected
      }
      cache?.set(name, master)
    }
    if (options.rowSizing === 'content') {
      this.heights = []
      this.bottom = master.height - (master.margins?.bottom ?? 0)
    }
    this.measure = options.measureHeight
    this.page = { number, side, master, items: [] }
    if (name !== undefined) this.page.masterName = name
    const { columns, rows, width, height, columnGap = 0, rowGap = 0, margins = {} } = master
    this.x = margins.left ?? 0
    this.y = margins.top ?? 0
    const right = margins.right ?? 0
    const bottom = margins.bottom ?? 0
    if (!positiveInteger(rows) || !positiveInteger(columns) || !positiveInteger(rows * columns) ||
        !Number.isFinite(width + height + this.x + this.y + right + bottom + columnGap + rowGap) ||
        Math.min(this.x, this.y, right, bottom, columnGap, rowGap) < 0) {
      throw new RangeError('Invalid grid geometry')
    }
    this.dx = (width - this.x - right + columnGap) / columns
    this.dy = (height - this.y - bottom + rowGap) / rows
    if (this.dx <= columnGap || this.dy <= rowGap) throw new RangeError('Grid cells require positive dimensions')
    if (master.columnWeights) {
      const freeWidth = width - this.x - right - (columns - 1) * columnGap
      this.xs = weightedEdges(master.columnWeights, columns, freeWidth, columnGap)
    }
    if (master.rowWeights) {
      const freeHeight = height - this.y - bottom - (rows - 1) * rowGap
      this.ys = weightedEdges(master.rowWeights, rows, freeHeight, rowGap)
    }
    this.across = master.order !== 'column'
    this.stride = this.across ? columns : rows
    this.mask = new Uint8Array(columns * rows)
    for (const { row, column, rowSpan = 1, columnSpan = 1 } of master.reserved ?? []) {
      if (!Number.isInteger(row) || !Number.isInteger(column) || row < 0 || column < 0 ||
          !positiveInteger(rowSpan) || !positiveInteger(columnSpan) || row + rowSpan > rows || column + columnSpan > columns) {
        throw new RangeError('Reserved area outside grid')
      }
      mark(this.mask, columns, row, column, rowSpan, columnSpan, 1)
    }
  }

  // Preserve full row heights on a partially occupied opening sheet.
  limitHeight(bottom: number): void {
    if (this.heights) { this.bottom = Math.min(this.bottom, bottom); return }
    const { rows, columns, rowGap = 0 } = this.page.master
    for (let row = 0; row < rows; row++) {
      const edge = this.y + (this.ys ? this.ys[row + 1]! : (row + 1) * this.dy) - rowGap
      if (exceeds(edge, bottom, rows + 2)) {
        this.mask.fill(1, row * columns)
        return
      }
    }
  }

  remaining(limit?: number): FlowSpace {
    const { master } = this.page
    const { columns, rows } = master
    let freeCells = 0
    let first = rows
    for (let i = this.next; i < this.mask.length; i++) {
      const major = Math.floor(i / this.stride)
      const minor = i % this.stride
      const row = this.across ? major : minor
      const col = this.across ? minor : major
      if (this.mask[row * columns + (master.direction === 'rtl' ? columns - 1 - col : col)]) continue
      freeCells++
      first = Math.min(row, first)
    }
    let top = this.y + (this.ys ? this.ys[first]! : first * this.dy)
    if (this.heights) {
      top = this.y
      for (const item of this.page.items) if (item.row < first)
        top = Math.max(top, item.y + item.height + (master.rowGap ?? 0))
    }
    const bottom = Math.min(master.height - (master.margins?.bottom ?? 0), limit ?? Infinity)
    return { freeCells, availableHeight: Math.max(0, bottom - top) }
  }

  columnWidths(spans: Set<number | 'all'>, target: Set<number>) {
    const { columns, columnGap = 0 } = this.page.master
    for (const count of spans) {
      const n = count === 'all' ? columns : count
      if (n > columns) continue
      if (!this.xs) target.add(n * this.dx - columnGap)
      else for (let i = 0; i <= columns - n; i++) target.add(this.xs[i+n]! - this.xs[i]! - columnGap)
    }
  }

  private rewind(length: number, position: number): void {
    const { items, master } = this.page
    while (items.length > length) {
      const cell = items.pop()!
      mark(this.mask, master.columns, cell.row, cell.column, cell.rowSpan, cell.columnSpan, 0)
    }
    if (this.heights) {
      this.heights.length = length
      this.sizeRows()
    }
    const changes = this.changes
    if (changes) {
      while (changes.length && changes[changes.length - 1]!.position >= length) {
        const change = changes.pop()!
        this.labels![change.track] = change.previous
      }
    }
    this.next = position
  }

  // Compatible sequences are prefixes of the longest one. Check every
  // touched track before extending any of them. Keep an undo log for
  // tentative placements inside page and track keeps.
  private align(first: number, count: number, keys: readonly string[]): boolean {
    const labels = this.labels ??= []
    for (let i = first; i < first + count; i++) {
      const previous = labels[i]
      if (!previous) continue
      const length = Math.min(keys.length, previous.length)
      for (let k = 0; k < length; k++) if (keys[k] !== previous[k]) return false
    }
    const changes = this.changes ??= []
    for (let i = first; i < first + count; i++) {
      const previous = labels[i]
      if (previous && previous.length >= keys.length) continue
      changes.push({ position: this.page.items.length, track: i, previous })
      labels[i] = keys
    }
    return true
  }

  // Each spanning cell constrains its bottom edge relative to its top.
  // Solve in physical row order, including items placed in column order.
  private sizeRows() {
    const { master, items } = this.page
    const gap = master.rowGap ?? 0
    const edges = new Float64Array(master.rows + 1)
    edges[0] = this.y
    let used = 0
    for (let r = 0; r < master.rows; r++) {
      const top = edges[r]!
      edges[r + 1] = Math.max(edges[r + 1]!, top + gap)
      for (const reserved of master.reserved ?? []) {
        if (r >= reserved.row && r < reserved.row + (reserved.rowSpan ?? 1))
          edges[r + 1] = Math.max(edges[r + 1]!, top + (this.ys ? this.ys[r + 1]! - this.ys[r]! : this.dy))
      }
      for (let i = 0; i < items.length; i++) {
        const cell = items[i]!
        if (cell.row !== r) continue
        used = Math.max(used, r + cell.rowSpan)
        const step = (this.heights![i]! + gap) / cell.rowSpan
        for (let k = 1; k <= cell.rowSpan; k++) edges[r + k] = Math.max(edges[r + k]!, top + step * k)
      }
      if (r >= used && edges[r + 1]! === top + gap) {
        const later = items.some(cell => cell.row > r)
        if (!later) break
      }
    }
    if (used && exceeds(edges[used]! - gap, this.bottom, used + 2)) return false
    for (const item of items) {
      item.y = edges[item.row]!
      item.height = edges[item.row + item.rowSpan]! - item.y - gap
    }
    return true
  }

  private requiredRows(record: T, entry: GridEntry, width: number, row: number, minimum: number): number {
    if (entry.measurements) {
      const candidate = typeof entry.measurements==='function' ? entry.measurements(width) : entry.measurements[width]
      if (typeof candidate==='string') throw new RangeError(candidate)
      const height = typeof candidate==='object' ? candidate.height : candidate
      if (!(height !== undefined && height > 0)) throw new Error('Missing text measurement at width ' + width)
      entry.measured = { width, height }
      return minimum
    }
    if (!this.measure) return minimum
    const { index } = entry
    if (entry.measured?.width !== width) {
      const height = this.measure(record, width, index)
      if (!Number.isFinite(height) || height < 0) {
        throw new RangeError('Invalid measured height for grid record ' + index)
      }
      entry.measured = { width, height }
    }
    const gap = this.page.master.rowGap ?? 0
    if (this.heights) return minimum
    const height = entry.measured.height
    return this.ys ? fittingSpan(this.ys, row, minimum, gap, height, false) : equalSpan(this.dy, minimum, gap, height)
  }

  private place(record: T, entry: GridEntry, limit: number): boolean {
    const { index, spec } = entry
    const { master, items } = this.page
    const { columns, rows } = master
    const minimum = spec.rowSpan === 'all' ? rows : spec.rowSpan ?? 1
    const gap = master.columnGap ?? 0
    const reverse = master.direction === 'rtl'
    const minWidth = spec.minWidth ?? 0
    const base = spec.columnSpan === 'all' ? columns : spec.columnSpan ?? 1
    const minColumns = !this.xs && minWidth > 0 ? equalSpan(this.dx, base, gap, minWidth) : base
    if (minColumns > columns || minimum > rows) return false
    let cs = minColumns
    let width = cs * this.dx - gap
    let rs = minimum
    if (!this.xs && !this.ys && typeof entry.measurements!=='function') {
      rs = this.requiredRows(record, entry, width, 0, minimum)
      if (rs > rows) return false
    }
    while (this.next < limit) {
      const position = this.next++
      const major = Math.floor(position / this.stride)
      const minor = position % this.stride
      const row = this.across ? major : minor
      const offset = this.across ? minor : major
      if (row + minimum > rows || offset + minColumns > columns) continue
      if (this.xs && minWidth > 0) {
        cs = fittingSpan(this.xs, reverse ? columns - offset : offset, base, gap, minWidth, reverse)
        if (offset + cs > columns) continue
      }
      const column = reverse ? columns - offset - cs : offset
      if (typeof entry.measurements==='function' && !free(this.mask,columns,row,column,minimum,cs)) continue
      if (this.xs || this.ys || typeof entry.measurements==='function') {
        if (this.xs) width = this.xs[column + cs]! - this.xs[column]! - gap
        rs = this.requiredRows(record, entry, width, row, minimum)
      }
      if (row + rs > rows) continue
      if (!free(this.mask, columns, row, column, rs, cs)) continue
      if (this.heights) {
        const height = spec.height ?? entry.measured?.height ?? ((this.ys ? this.ys[row + rs]! - this.ys[row]! : rs * this.dy) - (master.rowGap ?? 0))
        this.heights.push(height)
        items.push({ record, index, row, column, rowSpan: rs, columnSpan: cs, x: this.x + (this.xs ? this.xs[column]! : column * this.dx), y: 0, width, height })
        const fits = this.sizeRows()
        items.pop()
        if (!fits) { this.heights.pop(); continue }
      }
      if (spec.trackLabels?.length && !this.align(major, this.across ? rs : cs, spec.trackLabels)) {
        if (this.heights) { this.heights.pop(); this.sizeRows() }
        this.next = (major + 1) * this.stride
        continue
      }
      mark(this.mask, columns, row, column, rs, cs, 1)
      items.push({
        record, index, row, column, rowSpan: rs, columnSpan: cs,
        x: this.x + (this.xs ? this.xs[column]! : column * this.dx),
        y: this.y + (this.ys ? this.ys[row]! : row * this.dy),
        width, height: (this.ys ? this.ys[row + rs]! - this.ys[row]! : rs * this.dy) - (master.rowGap ?? 0),
      })
      if (this.heights) this.sizeRows()
      if (entry.repeated) items[items.length - 1]!.repeated = true
      return true
    }
    return false
  }

  // A page-level keep can contain several independent same-track runs.
  placeRun(records: readonly T[], run: GridEntry[]): boolean {
    const oldLength = this.page.items.length
    const oldNext = this.next
    for (let i = 0; i < run.length;) {
      if (run[i]!.spec.breakBefore === 'track') this.next = Math.ceil(this.next / this.stride) * this.stride
      let end = i + 1
      while (end < run.length && run[end - 1]!.spec.keepWithNext === 'track') end++
      const length = this.page.items.length
      let placed = false
      while (this.next < this.mask.length) {
        const limit = end === i + 1 ? this.mask.length : (Math.floor(this.next / this.stride) + 1) * this.stride
        let j = i
        while (j < end && this.place(records[run[j]!.index]!, run[j]!, limit)) j++
        if (j === end) {
          placed = true
          break
        }
        this.rewind(length, limit)
      }
      if (!placed) {
        this.rewind(oldLength, oldNext)
        return false
      }
      i = end
    }
    return true
  }
}

function readRun<T>(records: readonly T[], options: GridOptions<T>, start: number, run: GridEntry[]): void {
  for (let i = start; i < records.length; i++) {
    const spec = options.item ? options.item(records[i]!, i) : {}
    const name = spec.masterName
    if (name !== undefined && (typeof name !== 'string' || !name.length || !options.namedMasters ||
        !Object.prototype.hasOwnProperty.call(options.namedMasters, name) || !options.namedMasters[name])) {
      throw new RangeError('Unknown grid master for record ' + i)
    }
    if (i > start && name !== run[0]!.spec.masterName) {
      throw new Error('Conflicting grid master and keep at record ' + i)
    }
    if (spec.height !== undefined && (!Number.isFinite(spec.height) || spec.height <= 0)) throw new RangeError('Invalid content height')
    if (spec.minWidth !== undefined && (!Number.isFinite(spec.minWidth) || spec.minWidth < 0)) {
      throw new RangeError('Invalid minimum width for grid record ' + i)
    }
    if ((spec.rowSpan !== 'all' && !positiveInteger(spec.rowSpan ?? 1)) ||
        (spec.columnSpan !== 'all' && !positiveInteger(spec.columnSpan ?? 1))) {
      throw new RangeError(`Invalid span for grid record ${i}`)
    }
    if (i > start && spec.breakBefore &&
        (spec.breakBefore !== 'track' || run[run.length - 1]!.spec.keepWithNext === 'track')) {
      throw new Error(`Conflicting grid break and keep at record ${i}`)
    }
    run.push({ index: i, spec })
    if (!spec.keepWithNext) break
  }
}

export function collectGridWidths(master: GridMaster, spans: Set<number | 'all'>, target: Set<number>) {
  new GridCursor({master}, 0).columnWidths(spans, target)
}

export interface FlowSpace {
  freeCells: number
  availableHeight: number
}

/** Consume one area. Only successful runs advance the caller's stream. */
export function takeGrid<T>(records: readonly T[], start: number, options: GridOptions<T>,
  firstArea: boolean, opening: boolean, limit: number | undefined, capacity: number | undefined, repeat: number | undefined,
  decide: (row: T, index: number, space: FlowSpace) => { record: T; placement: GridItem }, measurements?: (row: T) => GridEntry['measurements']) {
  const cursor = new GridCursor(options, 0)
  if (limit !== undefined) cursor.limitHeight(limit)
  let next = start
  let sideBreak = false
  let blocked = false
  const prepared = new Map<number, T>()
  let space: FlowSpace
  const spec = { ...options, item(row: T, index: number) {
    const result = decide(row, index, space)
    prepared.set(index, result.record)
    return result.placement
  } }
  while (next < records.length) {
    space = cursor.remaining(limit)
    if (!space.freeCells) break
    const run: GridEntry[] = []
    readRun(records, spec, next, run)
    const first = run[0]!.spec
    if (first.breakBefore && first.breakBefore !== 'track') {
      if (!opening || next !== start) { blocked = true; break }
      if (!matchesPageSide(cursor.page, first.breakBefore)) { sideBreak = true; break }
    }
    if (firstArea && next === start && repeat !== undefined && first.repeatHeader === undefined) {
      run.unshift({ index: repeat, spec: spec.item(records[repeat]!, repeat), repeated: true })
    }
    if (measurements) for (const entry of run) entry.measurements = measurements(prepared.get(entry.index)!)
    if (capacity !== undefined && cursor.page.items.length + run.length > capacity) break
    const count = cursor.page.items.length
    if (!cursor.placeRun(records, run)) break
    for (let i = count; i < cursor.page.items.length; i++) {
      const item = cursor.page.items[i]!
      item.record = prepared.get(item.index)!
    }
    for (const entry of run) {
      if (entry.repeated) continue
      if (entry.spec.repeatHeader !== undefined) repeat = entry.spec.repeatHeader ? entry.index : undefined
      next++
    }
  }
  return { page: cursor.page, next, repeat, sideBreak, blocked }
}

function nextHeading(run: GridEntry[], heading?: GridEntry): GridEntry | undefined {
  for (const entry of run) {
    if (entry.spec.repeatHeader !== undefined) {
      heading = entry.spec.repeatHeader ? { ...entry, repeated: true } : undefined
    }
  }
  return heading
}

function continuation(run: GridEntry[], heading?: GridEntry): GridEntry[] {
  const first = run[0]!
  if (!heading || first.spec.repeatHeader !== undefined) return run
  const next = [heading, ...run]
  if (first.spec.breakBefore === 'track') {
    next[1] = { index: first.index, spec: { ...first.spec, breakBefore: undefined } }
  }
  return next
}

interface Prefix<T> {
  end: number
  copies: number
  penalty: number
  rank: number
  previous?: Prefix<T>
  page?: GridPage<T>
  length: number
}

// All cuts from one page start share that cursor's longest page. Retain only
// the cut length until the winning chain has been selected.
function materialize<T>(last: Prefix<T>): GridPage<T>[] {
  const result: GridPage<T>[] = []
  for (let p = last; p.previous; p = p.previous) {
    const page = p.page!
    page.items.length = p.length
    result.push(page)
  }
  return result.reverse()
}

function comparePrefixes<T>(a: Prefix<T>, b: Prefix<T>): number {
  return a.previous!.rank - b.previous!.rank || b.end - a.end
}

// Prefixes are visited in fullest-first order, so equal costs retain the first cut.
function improves<T>(prior: Prefix<T> | undefined, copies: number, penalty: number): boolean {
  return !prior || copies < prior.copies || (copies === prior.copies && penalty < prior.penalty)
}

// A layer contains every reachable cut after the same number of physical
// pages. At a given cut the active heading is fixed by the source sequence.
type OpeningSheet = { limits: number[]; capacity?: number; minimum: number }

function compactGrid<T>(records: readonly T[], options: GridOptions<T>, areasPerPage: number, partial?: OpeningSheet): GridPage<T>[] {
  const openingLimits = partial?.limits
  const openingCapacity = partial?.capacity
  const runs: GridEntry[][] = []
  const headings: (GridEntry | undefined)[] = []
  let dynamic = typeof options.master === 'function'
  let heading: GridEntry | undefined
  for (let i = 0; i < records.length;) {
    const run: GridEntry[] = []
    readRun(records, options, i, run)
    const name = run[0]!.spec.masterName
    if (name !== undefined && typeof options.namedMasters![name] === 'function') dynamic = true
    if (runs.length && runs[runs.length - 1]![0]!.spec.masterName !== name) heading = undefined
    runs.push(run)
    headings.push(heading)
    heading = nextHeading(run, heading)
    i += run.length
  }

  // Static masters recur every two pages. An earlier path to the same cut
  // and side always wins because it can use exactly the same suffix.
  const seen = dynamic ? undefined : new Uint8Array(runs.length + 1)
  let layer: Prefix<T>[] = [{ end: 0, copies: 0, penalty: 0, rank: 0, length: 0 }]
  for (let depth = 0; ; depth++) {
    const best = new Map<number, Prefix<T>>()
    const sideBit = 1 << (depth % 2)
    // Different cuts at this depth may start with different designs.
    const cache = new Map<string | undefined, GridMaster>()
    let openers: Map<string | undefined, GridMaster> | undefined
    for (let rank = 0; rank < layer.length; rank++) {
      const previous = layer[rank]!
      const start = previous.end
      const name = runs[start]![0]!.spec.masterName
      // Competing cuts can reach both the opening and a continuation of
      // the same design at this depth, with different reserved cells.
      const opening = name !== undefined && (start === 0 || runs[start - 1]![0]!.spec.masterName !== name)
      const masters = opening ? (openers ??= new Map()) : cache
      const cursor = new GridCursor(options, depth, name, opening, masters)
      const page = cursor.page
      if (openingLimits && depth < areasPerPage) cursor.limitHeight(openingLimits[depth]!)
      const side = runs[start]![0]!.spec.breakBefore
      if (areasPerPage > 1) {
        page.number = (options.startPageNumber ?? 1) + Math.floor(depth / areasPerPage)
        page.side = page.number % 2 ? 'right' : 'left'
      }
      const missedFirstArea = openingLimits && depth > 0 && depth < areasPerPage && start === 0
      if (missedFirstArea || (side && side !== 'track' && (depth % areasPerPage !== 0 || (openingLimits && depth < areasPerPage))) || !matchesPageSide(page, side)) {
        // Every path reaching this forced break needs the same blank page.
        const prior = best.get(start)
        if ((!seen || !(seen[start]! & sideBit)) && improves(prior, previous.copies, previous.penalty)) {
          best.set(start, { previous, page, end: start, copies: previous.copies,
            penalty: previous.penalty, rank: 0, length: 0 })
        }
        continue
      }
      const first = continuation(runs[start]!, headings[start])
      const copies = previous.copies + (first[0]!.repeated ? 1 : 0)
      for (let i = start; i < runs.length; i++) {
        const run = i === start ? first : runs[i]!
        const before = run[0]!.spec.breakBefore
        if (i > start && (run[0]!.spec.masterName !== name || (before && before !== 'track'))) break
        const exceedsOpening = openingCapacity !== undefined && depth < areasPerPage &&
          run[run.length - 1]!.index + 1 + copies > openingCapacity
        if (exceedsOpening || !cursor.placeRun(records, run)) {
          if (i === start && openingLimits && depth < areasPerPage && !best.has(start)) {
            best.set(start, { previous, page, end: start, copies: previous.copies, penalty: previous.penalty, rank: 0, length: 0 })
          }
          break
        }
        // A heading alone may occupy a full sheet when requested. The
        // minimum only constrains the partial sheet after another section.
        if (partial && depth === 0 && page.items.length < partial.minimum) {
          best.set(0, { previous, page, end: 0, copies: 0, penalty: 0, rank: 0, length: 0 })
          continue
        }
        const end = i + 1
        if (seen && (seen[end]! & sideBit)) continue
        const prior = best.get(end)
        if (prior && copies > prior.copies) continue
        let penalty = previous.penalty
        if (options.pagePenalty) {
          // The cursor extends the same array on the next trial. Keep the
          // candidate's membership stable outside the planner.
          const value = options.pagePenalty({ ...page, items: page.items.slice() }, end === runs.length)
          if (!Number.isFinite(value) || value < 0 || !Number.isFinite(penalty + value)) {
            throw new RangeError('Invalid grid page penalty on page ' + page.number)
          }
          penalty += value
        }
        if (improves(prior, copies, penalty)) {
          best.set(end, { previous, page: options.rowSizing === 'content' ? { ...page, items: page.items.map(cell => ({ ...cell })) } : page, end, copies, penalty, rank: 0, length: page.items.length })
        }
      }
    }
    const complete = best.get(runs.length)
    if (complete) return materialize(complete)
    if (!best.size) {
      const run = runs[layer[0]!.end]!
      throw new RangeError(`Grid records ${run[0]!.index}–${run[run.length - 1]!.index} do not fit page ${(options.startPageNumber ?? 1) + depth}`)
    }
    layer = Array.from(best.values()).sort(comparePrefixes)
    for (let i = 0; i < layer.length; i++) {
      const prefix = layer[i]!
      prefix.rank = i
      if (seen && (!openingLimits || depth >= areasPerPage)) seen[prefix.end] = seen[prefix.end]! | sideBit
    }
  }
}


/** Paginate records in source order, without backfilling holes left by spans. */
export function layoutGrid<T>(records: readonly T[], options: GridOptions<T>): GridPage<T>[] {
  return layoutGridFlow(records, options, 1)
}

// Explicit page breaks skip the remaining areas on the physical sheet.
export function layoutGridFlow<T>(records: readonly T[], options: GridOptions<T>, areasPerPage: number, partial?: OpeningSheet): GridPage<T>[] {
  const pages: GridPage<T>[] = []
  if (options.pagePenalty && options.pagination !== 'compact') {
    throw new Error('Grid pagePenalty requires compact pagination')
  }
  if (!records.length) return pages
  if (options.pagination === 'compact') return compactGrid(records, options, areasPerPage, partial)
  let cursor: GridCursor<T> | undefined
  let heading: GridEntry | undefined
  const run: GridEntry[] = []
  for (let start = 0; start < records.length;) {
    run.length = 0
    readRun(records, options, start, run)
    const first = run[0]!.spec
    const before = first.breakBefore
    const name = first.masterName
    const opening = name !== undefined && cursor?.page.masterName !== name
    if (!cursor || cursor.page.masterName !== name || (before && before !== 'track')) {
      if (cursor) {
        pages.push(cursor.page)
        if (cursor.page.masterName !== name) heading = undefined
      }
      while (pages.length % areasPerPage) pages.push(new GridCursor(options, pages.length, name).page)
      cursor = new GridCursor(options, pages.length, name, opening)
    }
    const folio = (options.startPageNumber ?? 1) + Math.floor(pages.length / areasPerPage)
    if (!matchesPageSide(areasPerPage === 1 ? cursor.page : { number: folio, side: folio % 2 ? 'right' : 'left' }, before)) {
      pages.push(cursor.page)
      while (pages.length % areasPerPage) pages.push(new GridCursor(options, pages.length, name).page)
      cursor = new GridCursor(options, pages.length, name, opening)
    }

    // Only repeat after a real break. Commit the heading and its first
    // continuation together, never an isolated heading on an empty page.
    if (cursor.page.items.length === 0 || !cursor.placeRun(records, run)) {
      if (cursor.page.items.length) {
        pages.push(cursor.page)
        cursor = new GridCursor(options, pages.length, name)
      }
      const next = continuation(run, heading)
      if (!cursor.placeRun(records, next)) {
        throw new RangeError(`Grid records ${start}–${start + run.length - 1} do not fit page ${cursor.page.number}`)
      }
    }
    heading = nextHeading(run, heading)
    start += run.length
  }
  pages.push(cursor!.page)
  return pages
}

/** Render only after pagination, so unsuccessful placements never invoke content callbacks. */
export function renderGrid<T>(pages: readonly GridPage<T>[], renderer: GridRenderer<T>): RenderDocument {
  return renderPlacements(pages, renderer)
}
