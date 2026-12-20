import type { RenderDocument, RenderNode } from '../types/render.js'
import { renderPlacements } from './placements.js'

export interface SpreadMaster {
  /** Physical dimensions of one page in points. */
  width: number
  height: number
  top?: number
  bottom?: number
  /** Physical left-to-right tracks, measured from the left edge of the pair. */
  columns: readonly { x: number; width: number }[]
}

export interface SpreadItem {
  /** Omit to search available tracks by increasing top edge. */
  column?: number
  columnSpan?: number
  gapBefore?: number
  breakBefore?: 'spread'
  keepWithNext?: boolean
}

export interface SpreadOptions<T> {
  master: SpreadMaster
  binding?: 'left' | 'right'
  startPageNumber?: number
  item?: (record: T, index: number) => SpreadItem
  measureHeight: (record: T, width: number, index: number) => number
}

export interface SpreadPlacement<T> {
  record: T
  index: number
  column: number
  columnSpan: number
  /** Visible box relative to this page. */
  x: number
  y: number
  width: number
  height: number
  /** Distance from the left edge of the complete item to this fragment. */
  offset: number
  fullWidth: number
}

export interface SpreadPage<T> {
  number: number
  side: 'left' | 'right'
  master: SpreadMaster
  items: SpreadPlacement<T>[]
}

export interface SpreadRenderer<T> {
  content: (placement: SpreadPlacement<T>, page: SpreadPage<T>) => RenderNode[]
  background?: (page: SpreadPage<T>, pageCount: number) => RenderNode[]
  foreground?: (page: SpreadPage<T>, pageCount: number) => RenderNode[]
  images?: RenderDocument['images']
}

interface Choice {
  column: number
  span: number
  x: number
  y: number
  width: number
  height: number
}

function choices<T>(records: readonly T[], options: SpreadOptions<T>, spec: SpreadItem, i: number, ends: number[]): Choice[] {
  const { columns, height, bottom = 0 } = options.master
  const { column, columnSpan: span = 1, gapBefore: gap = 0 } = spec
  const first = column ?? 0
  const last = column ?? columns.length - span
  if (!Number.isSafeInteger(span) || span < 1 || !Number.isSafeInteger(first) || first < 0 ||
      last + span > columns.length || first > last || !Number.isFinite(gap) || gap < 0) {
    throw new RangeError('Invalid spread item at record ' + i)
  }
  const fits: Choice[] = []
  for (let j = first; j <= last; j++) {
    const x = columns[j]!.x
    const right = columns[j + span - 1]!
    const width = span === 1 ? right.width : right.x + right.width - x
    let top = ends[j]!
    for (let k = j + 1; k < j + span; k++) top = Math.max(top, ends[k]!)
    const y = top + gap
    const h = options.measureHeight(records[i]!, width, i)
    if (!Number.isFinite(h) || h <= 0) throw new RangeError('Invalid spread height at record ' + i)
    if (y + h <= height - bottom) fits.push({ column: j, span, x, y, width, height: h })
  }
  const order = options.binding === 'right' ? -1 : 1
  return fits.sort((a, b) => a.y - b.y || order * (a.column - b.column))
}

// Try the entire keep chain before publishing either half. An early free
// choice may need to move out of the way of a later pinned item.
function fit<T>(records: readonly T[], options: SpreadOptions<T>, start: number, run: SpreadItem[], ends: number[]): Choice[] | undefined {
  const stack: { before: number[]; choices: Choice[]; next: number }[] = []
  const result: Choice[] = []
  let i = 0
  while (i < run.length) {
    if (stack.length === i) {
      stack.push({ before: ends.slice(), choices: choices(records, options, run[i]!, start + i, ends), next: 0 })
    }
    const frame = stack[i]!
    if (frame.next === frame.choices.length) {
      stack.pop()
      if (i === 0) return undefined
      i--
      const previous = result[i]!
      for (let j = previous.column; j < previous.column + previous.span; j++) ends[j] = stack[i]!.before[j]!
      continue
    }
    const chosen = frame.choices[frame.next++]!
    result[i++] = chosen
    ends.fill(chosen.y + chosen.height, chosen.column, chosen.column + chosen.span)
  }
  return result
}

/** Pack records in paired pages. An item crossing the spine yields two visible fragments. */
export function layoutSpreads<T>(records: readonly T[], options: SpreadOptions<T>): SpreadPage<T>[] {
  const { master, startPageNumber: first = 2 } = options
  const { width, height, columns, top = 0, bottom = 0 } = master
  if (!Number.isSafeInteger(first) || first < 2 || first % 2) throw new RangeError('Expected an even spread start')
  if (!columns.length || !Number.isFinite(2 * width + height + top + bottom) ||
      width <= 0 || top < 0 || bottom < 0 || height <= top + bottom) throw new RangeError('Invalid spread master')
  let edge = 0
  for (const c of columns) {
    if (!(c.x >= edge && c.width > 0 && c.x + c.width <= 2 * width)) throw new RangeError('Invalid spread column')
    edge = c.x + c.width
  }
  const pages: SpreadPage<T>[] = []
  const ends = columns.map(() => top)
  const reverse = options.binding === 'right'
  const run: SpreadItem[] = []
  for (let start = 0; start < records.length;) {
    run.length = 0
    for (let i = start; i < records.length; i++) {
      const item = options.item ? options.item(records[i]!, i) : {}
      if (i > start && item.breakBefore) throw new Error('Conflicting spread break and keep at record ' + i)
      run.push(item)
      if (!item.keepWithNext) break
    }
    let fresh = !pages.length || run[0]!.breakBefore === 'spread'
    let placements: Choice[] | undefined
    if (!fresh) {
      placements = fit(records, options, start, run, ends)
      fresh = !placements
    }
    if (fresh) {
      const number = first + pages.length
      if (!Number.isSafeInteger(number + 1)) throw new RangeError('Invalid spread page number')
      placements = fit(records, options, start, run, ends.fill(top))
      pages.push({ master, number, side: reverse ? 'right' : 'left', items: [] },
        { master, number: number + 1, side: reverse ? 'left' : 'right', items: [] })
    }
    if (!placements) throw new RangeError('Records do not fit a spread starting at record ' + start)
    for (const p of placements) {
      const index = start++
      for (let half = 0; half < 2; half++) {
        const origin = half * width
        const left = Math.max(p.x, origin)
        const right = Math.min(p.x + p.width, origin + width)
        if (right <= left) continue
        const page = pages[pages.length - 2 + (reverse ? 1 - half : half)]!
        page.items.push({ record: records[index]!, index, column: p.column, columnSpan: p.span,
          x: left - origin, y: p.y, width: right - left, height: p.height, offset: left - p.x, fullWidth: p.width })
      }
    }
  }
  return pages
}

/** Content uses full item coordinates. Clip only after translating each fragment into its page. */
export function renderSpreads<T>(pages: readonly SpreadPage<T>[], renderer: SpreadRenderer<T>): RenderDocument {
  return renderPlacements<SpreadPage<T>>(pages, {
    ...renderer,
    clip: true,
    content: (p, page) => [{
      type: 'group', x: -p.offset, y: 0, width: p.fullWidth, height: p.height, children: renderer.content(p, page),
    }],
  })
}
