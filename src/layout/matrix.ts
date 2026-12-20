import type { RenderDocument, RenderNode } from '../types/render.js'
import { distribution, exceeds, type StackPacking } from './stack.js'
import { renderPlacements } from './placements.js'

export interface MatrixMaster {
  width: number
  height: number
  top?: number
  bottom?: number
  left?: number
  right?: number
  /** Space reserved by default on every sheet for column and row headings. */
  headingHeight?: number
  stubWidth?: number
}

export interface MatrixTrack<K> {
  key: K
  /** Index on the original axis before pagination. */
  index: number
  /** Physical position on this page. */
  start: number
  size: number
}

export interface MatrixHeaderLevel<K> {
  /** Equal adjacent group keys merge only when every parent level also matches. */
  group: (key: K, index: number) => unknown
  keepTogether?: boolean
}

export interface MatrixHeader<K> {
  level: number
  key: unknown
  tracks: readonly MatrixTrack<K>[]
  start: number
  size: number
  continuesBefore: boolean
  continuesAfter: boolean
}

export interface MatrixEntry<T> {
  record: T
  index: number
}

export interface MatrixCell<T, R, C> {
  row: R
  column: C
  width: number
  entries: readonly MatrixEntry<T>[]
}

export interface MatrixPlacement<T, R, C> extends MatrixCell<T, R, C> {
  x: number
  y: number
  height: number
}

export interface MatrixOptions<T, R, C> {
  master: MatrixMaster
  /** Swap side margins on even pages. */
  mirrorMargins?: boolean
  /** Reserve the side strip beyond the first horizontal band. Defaults to true. */
  repeatStub?: boolean
  /** Reserve the top strip beyond the first vertical band. Defaults to true. */
  repeatHeading?: boolean
  startPageNumber?: number
  /** Explicit keys, first occurrence order, or a stable comparator on distinct keys. */
  rows: readonly R[] | 'auto' | ((a: R, b: R) => number)
  /** Explicit keys, first occurrence order, or a stable comparator on distinct keys. */
  columns: readonly C[] | 'auto' | ((a: C, b: C) => number)
  rowKey: (record: T, index: number) => R
  columnKey: (record: T, index: number) => C
  columnWidth: number | ((key: C, index: number) => number)
  /** Measured across all columns, including those printed on other pages. */
  rowHeight: number | ((key: R, cells: readonly MatrixCell<T, R, C>[], index: number) => number)
  /** Gutters between adjacent tracks on the same sheet, in points. */
  rowGap?: number
  columnGap?: number
  /** Distribute unused space per band. With 'stretch', sizes are minima and tracks grow equally. */
  rowPacking?: StackPacking | 'stretch'
  columnPacking?: StackPacking | 'stretch'
  rowHeaders?: readonly MatrixHeaderLevel<R>[]
  columnHeaders?: readonly MatrixHeaderLevel<C>[]
  keepRowWithNext?: (key: R, index: number) => boolean
  keepColumnWithNext?: (key: C, index: number) => boolean
  /** Start a new band before a group that would fit in a nonempty band. */
  breakBeforeRow?: (key: R, index: number, band: number) => boolean
  breakBeforeColumn?: (key: C, index: number, band: number) => boolean
  direction?: 'ltr' | 'rtl'
  pageOrder?: 'across' | 'down'
}

export interface MatrixPage<T, R, C> {
  number: number
  master: MatrixMaster
  rowBand: number
  columnBand: number
  rows: MatrixTrack<R>[]
  columns: MatrixTrack<C>[]
  rowHeaders: MatrixHeader<R>[]
  columnHeaders: MatrixHeader<C>[]
  headingY: number
  stubX: number
  items: MatrixPlacement<T, R, C>[]
}

export interface MatrixRenderer<T, R, C> {
  content: (cell: MatrixPlacement<T, R, C>, page: MatrixPage<T, R, C>) => RenderNode[]
  background?: (page: MatrixPage<T, R, C>, count: number) => RenderNode[]
  foreground?: (page: MatrixPage<T, R, C>, count: number) => RenderNode[]
  images?: RenderDocument['images']
  clip?: boolean
}

function axis<K>(keys: readonly K[], label: string): Map<K, number> {
  const indices = new Map<K, number>()
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!
    if (indices.has(key)) throw new Error('Duplicate matrix ' + label + ' at ' + i)
    indices.set(key, i)
  }
  return indices
}

interface HeaderRun {
  key: unknown
  first: number
  last: number
}

// Assign a shared run to each contiguous set of sibling tracks. A child
// cannot extend through a parent break even when both labels are equal.
function hierarchy<K>(keys: readonly K[], levels: readonly MatrixHeaderLevel<K>[] = []) {
  const runs: HeaderRun[][] = []
  const joined = new Set<number>()
  for (const level of levels) {
    const parents = runs[runs.length - 1]
    const row: HeaderRun[] = []
    for (let i = 0; i < keys.length; i++) {
      const key = level.group(keys[i]!, i)
      const prior = row[i - 1]
      if (prior && parents?.[i] === parents?.[i - 1]
        && (key === prior.key || (key !== key && prior.key !== prior.key))) {
        prior.last = i
        row.push(prior)
        if (level.keepTogether) joined.add(i - 1)
      } else row.push({ key, first: i, last: i })
    }
    runs.push(row)
  }
  return { runs, joined }
}

function headers<K>(tracks: MatrixTrack<K>[], runs: HeaderRun[][]): MatrixHeader<K>[] {
  const fragments: MatrixHeader<K>[] = []
  for (let level = 0; level < runs.length; level++) {
    const row = runs[level]!
    for (let i = 0; i < tracks.length;) {
      const first = tracks[i]!
      const group = row[first.index]!
      const end = Math.min(tracks.length, i + group.last - first.index + 1)
      const last = tracks[end - 1]!
      const start = Math.min(first.start, last.start)
      fragments.push({
        level, key: group.key, tracks: tracks.slice(i, end), start,
        size: Math.max(first.start + first.size, last.start + last.size) - start,
        continuesBefore: first.index > group.first,
        continuesAfter: last.index < group.last,
      })
      i = end
    }
  }
  return fragments
}

// Measure each track once. Slice the two axes independently so adjacent
// sheets agree on the size and order of their shared tracks.
function stretch(sizes: number[], first: number, end: number, free: number): void {
  if (free <= 0) return
  const extra = free / (end - first)
  for (let i = first; i < end; i++) sizes[i] = sizes[i]! + extra
}

function bands<K>(keys: readonly K[], sizes: number[], limit: number, continuation: number, gap: number, label: string,
  joined: Set<number>, keep: ((key: K, index: number) => boolean) | undefined,
  before: ((key: K, index: number, band: number) => boolean) | undefined, grow: boolean): number[] {
  if (!Number.isFinite(gap) || gap < 0) throw new RangeError('Invalid matrix ' + label + ' gap')
  const ends: number[] = []
  let used = 0, start = 0
  for (let i = 0; i < keys.length;) {
    const first = i
    let length = 0
    do {
      const size = sizes[i]!
      if (!Number.isFinite(size) || size <= 0) throw new RangeError('Invalid matrix ' + label + ' size at ' + i)
      if (i > first) length += gap
      length += size
      i++
    } while (i < keys.length && (joined.has(i - 1) || keep?.(keys[i - 1]!, i - 1)))
    const total = used + gap + length
    if (used && (exceeds(total, limit, 2 * (i - start)) || before?.(keys[first]!, first, ends.length))) {
      if (grow) stretch(sizes, start, first, limit - used)
      start = first
      ends.push(first)
      limit = continuation
      used = 0
    }
    if (exceeds(length, limit, 2 * (i - first))) throw new RangeError('Matrix ' + label + ' group does not fit at ' + first)
    if (used) used += gap
    used += length
  }
  if (keys.length) {
    if (grow) stretch(sizes, start, keys.length, limit - used)
    ends.push(keys.length)
  }
  return ends
}

function tracks<K>(keys: readonly K[], sizes: number[], ends: number[], band: number, origin: number, gap: number, reverse: boolean, limit: number, packing: StackPacking | 'stretch' = 'start'): MatrixTrack<K>[] {
  const list: MatrixTrack<K>[] = []
  const start = band ? ends[band - 1]! : 0
  const end = ends[band]!
  if (packing !== 'start' && packing !== 'stretch') {
    let used = 0
    for (let i = start; i < end; i++) used += sizes[i]! + (i === start ? 0 : gap)
    const [inset, extra] = distribution(end - start, limit - used, packing)
    origin += reverse ? -inset : inset
    gap += extra
  }
  for (let index = start; index < end; index++) {
    const size = sizes[index]!
    const start = reverse ? origin - size : origin
    list.push({ key: keys[index]!, index, start, size })
    origin = reverse ? start - gap : start + size + gap
  }
  return list
}

function resolveAxis<T, K>(
  records: readonly T[], spec: readonly K[] | 'auto' | ((a: K, b: K) => number),
  select: (record: T, index: number) => K,
): { keys: readonly K[], values?: K[] } {
  if (spec !== 'auto' && typeof spec !== 'function') return { keys: spec }
  const values: K[] = []
  const distinct = new Set<K>()
  for (let i = 0; i < records.length; i++) {
    const key = select(records[i]!, i)
    values.push(key)
    distinct.add(key)
  }
  if (spec === 'auto') return { keys: Array.from(distinct), values }
  // Sort wrapped keys so even undefined keys participate in the comparator.
  const sorted = Array.from(distinct, key => ({ key }))
  sorted.sort((a, b) => {
    const result = spec(a.key, b.key)
    if (!Number.isFinite(result)) throw new RangeError('Invalid matrix key comparison')
    return result
  })
  return { keys: sorted.map(item => item.key), values }
}

/** Paginate a keyed comparison table without aggregating or dropping duplicate entries. */
export function layoutMatrix<T, R, C>(records: readonly T[], options: MatrixOptions<T, R, C>): MatrixPage<T, R, C>[] {
  const { master, rowHeight, columnWidth, rowGap = 0, columnGap = 0, startPageNumber = 1 } = options
  const { width, height, top = 0, bottom = 0, left = 0, right = 0, headingHeight = 0, stubWidth = 0 } = master
  const w = width - left - right - stubWidth
  const h = height - top - bottom - headingHeight
  if (!Number.isFinite(w + h) || w <= 0 || h <= 0 || Math.min(top, bottom, left, right, headingHeight, stubWidth) < 0)
    throw new RangeError('Invalid matrix master')
  if (!Number.isSafeInteger(startPageNumber) || startPageNumber < 1) throw new RangeError('Invalid matrix page number')
  const { keys: rows, values: rowKeys } = resolveAxis(records, options.rows, options.rowKey)
  const { keys: columns, values: columnKeys } = resolveAxis(records, options.columns, options.columnKey)
  const ri = axis(rows, 'row')
  const ci = axis(columns, 'column')
  const widths = columns.map((key, i) => typeof columnWidth === 'number' ? columnWidth : columnWidth(key, i))
  const columnTree = hierarchy(columns, options.columnHeaders)
  const nextWidth = options.repeatStub === false ? width - left - right : w
  const nextHeight = options.repeatHeading === false ? height - top - bottom : h
  const horizontal = bands(columns, widths, w, nextWidth, columnGap, 'column', columnTree.joined, options.keepColumnWithNext, options.breakBeforeColumn, options.columnPacking === 'stretch')
  const data = rows.map(row => columns.map((column, i) => ({
    row, column, width: widths[i]!, entries: [] as MatrixEntry<T>[],
  })))
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!
    const r = ri.get(rowKeys ? rowKeys[i]! : options.rowKey(record, i))
    const c = ci.get(columnKeys ? columnKeys[i]! : options.columnKey(record, i))
    if (r === undefined || c === undefined) throw new RangeError('Unknown matrix key at record ' + i)
    data[r]![c]!.entries.push({ record, index: i })
  }
  if (!rows.length || !columns.length) return []
  const heights = rows.map((key, i) => typeof rowHeight === 'number' ? rowHeight : rowHeight(key, data[i]!, i))
  const rowTree = hierarchy(rows, options.rowHeaders)
  const vertical = bands(rows, heights, h, nextHeight, rowGap, 'row', rowTree.joined, options.keepRowWithNext, options.breakBeforeRow, options.rowPacking === 'stretch')
  const total = horizontal.length * vertical.length
  if (!Number.isSafeInteger(startPageNumber + (total - 1))) throw new RangeError('Invalid matrix page number')
  const down = options.pageOrder === 'down'
  const rtl = options.direction === 'rtl'
  const pages: MatrixPage<T, R, C>[] = []
  for (let i = 0; i < total; i++) {
    const number = startPageNumber + i
    const rowBand = down ? i % vertical.length : Math.floor(i / horizontal.length)
    const columnBand = down ? Math.floor(i / vertical.length) : i % horizontal.length
    const edge = options.mirrorMargins && number % 2 === 0 ? right : left
    const omitStub = columnBand > 0 && options.repeatStub === false
    const omitHeading = rowBand > 0 && options.repeatHeading === false
    const sheet = omitStub || omitHeading ? {
      ...master, ...(omitStub && { stubWidth: 0 }), ...(omitHeading && { headingHeight: 0 }),
    } : master
    const bodyWidth = columnBand ? nextWidth : w
    const bodyHeight = rowBand ? nextHeight : h
    const stubX = rtl ? edge + bodyWidth : edge
    const rowTracks = tracks(rows, heights, vertical, rowBand, top + (sheet.headingHeight ?? 0), rowGap, false, bodyHeight, options.rowPacking)
    const columnTracks = tracks(columns, widths, horizontal, columnBand, rtl ? stubX : edge + (sheet.stubWidth ?? 0), columnGap, rtl, bodyWidth, options.columnPacking)
    const items: MatrixPlacement<T, R, C>[] = []
    for (const r of rowTracks) for (const c of columnTracks) {
      items.push({ ...data[r.index]![c.index]!, x: c.start, y: r.start, height: r.size })
    }
    pages.push({ number, master: sheet, rowBand, columnBand, rows: rowTracks, columns: columnTracks,
      rowHeaders: omitStub ? [] : headers(rowTracks, rowTree.runs),
      columnHeaders: omitHeading ? [] : headers(columnTracks, columnTree.runs),
      headingY: top, stubX, items })
  }
  return pages
}

export function renderMatrix<T, R, C>(pages: readonly MatrixPage<T, R, C>[], renderer: MatrixRenderer<T, R, C>): RenderDocument {
  return renderPlacements<MatrixPage<T, R, C>>(pages, renderer)
}
