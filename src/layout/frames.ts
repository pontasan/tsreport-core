import type { RenderDocument, RenderNode } from '../types/render.js'
import { matchesPageSide, renderPlacements } from './placements.js'

export interface FrameArea {
  x: number
  y: number
  width: number
  height: number
  /** Vertical distance between consecutive items in this frame. */
  gap?: number
}

export interface FrameMaster {
  width: number
  height: number
  /** Reading order is the array order, independent of physical coordinates. */
  frames: readonly FrameArea[]
}

export interface FrameItem {
  /** A side break requires this item to fit on the requested page. */
  breakBefore?: 'frame' | 'page' | 'left' | 'right' | 'recto' | 'verso'
  keepWithNext?: boolean
  /** Link a group when it fits a reachable frame. Hard links remain mandatory. */
  preferKeepWithNext?: boolean
  /** A heading stays with its first item. False ends repetition before this item. */
  repeatHeader?: boolean
}

export interface FrameOptions<T> {
  master: FrameMaster
  first?: FrameMaster
  left?: FrameMaster
  right?: FrameMaster
  binding?: 'left' | 'right'
  startPageNumber?: number
  /** Minimize the tallest occupied depth on the last page or on each page. */
  columnFill?: 'auto' | 'balance' | 'balance-all'
  item?: (record: T, index: number) => FrameItem
  measureHeight: (record: T, width: number, index: number) => number
}

export interface FramePlacement<T> {
  record: T
  index: number
  frame: number
  repeated?: true
  x: number
  y: number
  width: number
  height: number
}

export interface FramePage<T> {
  number: number
  side: 'left' | 'right'
  master: FrameMaster
  items: FramePlacement<T>[]
}

export interface FrameRenderer<T> {
  content: (placement: FramePlacement<T>, page: FramePage<T>) => RenderNode[]
  background?: (page: FramePage<T>, pageCount: number) => RenderNode[]
  foreground?: (page: FramePage<T>, pageCount: number) => RenderNode[]
  clip?: boolean
  images?: RenderDocument['images']
}

function sheet<T>(options: FrameOptions<T>, index: number): FramePage<T> {
  const number = (options.startPageNumber ?? 1) + index
  if (!Number.isSafeInteger(number) || number < 1) throw new RangeError('Invalid frame page number')
  const side = (number % 2 === 1) === (options.binding !== 'right') ? 'right' : 'left'
  const master = (index === 0 ? options.first : undefined) ?? options[side] ?? options.master
  const { width, height, frames } = master
  if (!frames.length || !Number.isFinite(width + height) || width <= 0 || height <= 0) {
    throw new RangeError('Invalid frame master on page ' + number)
  }
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i]!
    const gap = f.gap ?? 0
    if (!Number.isFinite(f.x + f.y + f.width + f.height + gap) || Math.min(f.x, f.y, gap) < 0 ||
        f.width <= 0 || f.height <= 0 || f.x + f.width > width || f.y + f.height > height) {
      throw new RangeError('Invalid frame ' + i + ' on page ' + number)
    }
  }
  return { number, side, master, items: [] }
}

interface Entry {
  index: number
  spec: FrameItem
  width: number
  height: number
}

function measure<T>(records: readonly T[], options: FrameOptions<T>, entry: Entry, width: number): number {
  if (entry.width !== width) {
    const height = options.measureHeight(records[entry.index]!, width, entry.index)
    if (!Number.isFinite(height) || height < 0) throw new RangeError('Invalid height at record ' + entry.index)
    entry.width = width
    entry.height = height
  }
  return entry.height
}

interface Run {
  start: number
  end: number
  heading?: Entry
}

// Repartition one page. A cut is only legal at a run boundary. Moving a cut
// to the right never increases the cost of the suffix: a new continuation
// heading was already included in the removed run.
function balance<T>(
  page: FramePage<T>, records: readonly T[], options: FrameOptions<T>, entries: Entry[],
): void {
  const { frames } = page.master
  if (!page.items.length || frames.length === 1) return
  const first = page.items[0]!
  let heading = first.repeated ? entries[first.index] : undefined
  const last = page.items[page.items.length - 1]!.index
  const runs: Run[] = []
  for (let i = page.items[first.repeated ? 1 : 0]!.index; i <= last;) {
    const start = i
    const run: Run = { start, end: 0 }
    if (heading && entries[start]!.spec.repeatHeader === undefined) run.heading = heading
    do {
      const entry = entries[i++]!
      const spec = entry.spec
      if (spec.repeatHeader !== undefined) heading = spec.repeatHeader ? entry : undefined
      if (!spec.keepWithNext && !spec.repeatHeader) break
    } while (i <= last)
    run.end = i
    runs.push(run)
  }

  // previous[j] is the smallest possible maximum occupied depth for
  // the first j runs. For an increasing end, the first cut at which this
  // nondecreasing prefix cost reaches the suffix cost only moves forward.
  const n = runs.length
  let previous = new Float64Array(n + 1).fill(Infinity, 1)
  let current = new Float64Array(n + 1)
  const starts = new Float64Array(n)
  const cuts: Uint32Array[] = []
  for (const area of frames) {
    const gap = area.gap ?? 0
    const cut = new Uint32Array(n + 1)
    cuts.push(cut)
    let extent = 0
    let cursor = 0
    let minimum = 0
    for (let i = 0; i < n; i++) {
      const run = runs[i]!
      if (entries[run.start]!.spec.breakBefore || gap > area.height) {
        minimum = cursor = i
        extent = 0
      }
      const header = run.heading ? measure(records, options, run.heading, area.width) + gap : 0
      starts[i] = extent - header
      let runHeight = 0
      for (let j = run.start; j < run.end; j++) {
        if (j > run.start) runHeight += gap
        runHeight += measure(records, options, entries[j]!, area.width)
      }
      // An indivisible run may fit a different width. No candidate in this
      // frame can span it, so start a new prefix sum beyond it.
      if (!Number.isFinite(runHeight) ||
          runHeight - area.height > Number.EPSILON * runHeight * 2 * (run.end - run.start)) {
        extent = 0
        minimum = cursor = i + 1
        current[i + 1] = previous[i + 1]!
        cut[i + 1] = i + 1
        continue
      }
      const bottom = extent + runHeight
      extent = bottom + gap
      const limit = area.height + Number.EPSILON * bottom * 4 * (run.end - runs[0]!.start)
      while (cursor <= i) {
        const depth = bottom - starts[cursor]!
        if (depth <= limit && previous[cursor]! >= depth) break
        cursor++
      }
      // Leaving this frame empty also preserves the established reading order.
      let best = previous[i + 1]!
      let start = i + 1
      for (let j = Math.min(i, cursor); j >= Math.max(minimum, cursor - 1); j--) {
        const depth = bottom - starts[j]!
        const cost = Math.max(previous[j]!, depth)
        if (depth <= limit && cost < best) {
          best = cost
          start = j
        }
      }
      current[i + 1] = best
      cut[i + 1] = start
    }
    const swap = previous
    previous = current
    current = swap
  }
  if (!Number.isFinite(previous[n])) throw new RangeError('Cannot balance page ' + page.number)
  const divisions = new Uint32Array(frames.length + 1)
  divisions[frames.length] = n
  for (let i = frames.length - 1; i >= 0; i--) divisions[i] = cuts[i]![divisions[i + 1]!]!
  page.items.length = 0
  for (let i = 0; i < frames.length; i++) {
    const from = divisions[i]!
    const until = divisions[i + 1]!
    if (from === until) continue
    const { x, y, width, gap = 0 } = frames[i]!
    const run = runs[from]!
    let offset = 0
    for (let j = run.start - (run.heading ? 1 : 0); j < runs[until - 1]!.end; j++) {
      const entry = j < run.start ? run.heading! : entries[j]!
      const index = entry.index
      const height = measure(records, options, entry, width)
      const box: FramePlacement<T> = { record: records[index]!, index, frame: i, x, y: y + offset, width, height }
      if (j < run.start) box.repeated = true
      page.items.push(box)
      offset += height + gap
    }
  }
}


function fitsRun<T>(
  records: readonly T[], options: FrameOptions<T>, run: Entry[], heading: Entry | undefined,
  area: FrameArea, count: number, depth: number,
): boolean {
  const gap = area.gap ?? 0
  const start = !count && heading && run[0]!.spec.repeatHeader === undefined ? -1 : 0
  for (let i = start; i < run.length; i++) {
    if (i > start || count) depth += gap
    depth += measure(records, options, i < 0 ? heading! : run[i]!, area.width)
  }
  return Number.isFinite(depth) && depth - area.height <= Number.EPSILON * depth * 2 * (count + run.length - start)
}

function requiresSide(item: FrameItem): boolean {
  const b = item.breakBefore
  return b === 'left' || b === 'right' || b === 'recto' || b === 'verso'
}

// A preference is resolved once for the chain. Include the cost of a
// continuation heading on a fresh frame and remeasure at each distinct width.
function fitsChain<T>(
  records: readonly T[], options: FrameOptions<T>, run: Entry[], heading: Entry | undefined,
  current: FramePage<T>, pageIndex: number, frame: number, count: number, used: number,
): boolean {
  const limit = requiresSide(run[0]!.spec) ? 0 : 2
  for (let delta = 0; delta <= limit; delta++) {
    const master = delta ? sheet(options, pageIndex + delta).master : current.master
    for (; frame < master.frames.length; frame++) {
      if (fitsRun(records, options, run, heading, master.frames[frame]!, count, used)) return true
      used = count = 0
    }
    frame = used = count = 0
  }
  return false
}

/** Flow indivisible records through a sequence of frames, remeasuring at each new width. */
export function layoutFrames<T>(records: readonly T[], options: FrameOptions<T>): FramePage<T>[] {
  if (!records.length) return []
  let page = sheet(options, 0)
  const pages = [page]
  const fill = options.columnFill ?? 'auto'
  const entries: Entry[] | undefined = fill === 'auto' ? undefined : []
  let frame = 0
  let used = 0
  let count = 0
  let heading: Entry | undefined
  const run: Entry[] = []
  // Preserve measured widths and evaluate item() once even when a preference
  // yields to a forced break or the chain must be split.
  let queued: Entry[] = []
  let offset = 0
  for (let start = 0; start < records.length;) {
    run.length = 0
    let preferred = false
    for (let i = start; i < records.length; i++) {
      const entry: Entry = offset < queued.length ? queued[offset++]! : {
        index: i, spec: options.item ? options.item(records[i]!, i) : {}, width: 0, height: 0,
      }
      const spec = entry.spec
      if (i > start && spec.breakBefore) {
        const prior = run[run.length - 1]!.spec
        if (prior.keepWithNext || prior.repeatHeader) throw new Error('Conflicting frame break and keep at record ' + i)
        queued = [entry]
        offset = 0
        break
      }
      if (spec.repeatHeader && i + 1 === records.length) throw new RangeError('Heading without content at record ' + i)
      run.push(entry)
      if (spec.keepWithNext || spec.repeatHeader) continue
      if (!spec.preferKeepWithNext) break
      preferred = true
    }
    const first = run[0]!.spec
    const sideBreak = requiresSide(first)
    if (sideBreak) {
      // Advance off an occupied page, retaining a blank if the next side is wrong.
      while (page.items.length || !matchesPageSide(page, first.breakBefore)) {
        page = sheet(options, pages.length)
        pages.push(page)
      }
      frame = used = count = 0
    } else if (first.breakBefore === 'page' && page.items.length) frame = page.master.frames.length
    if (first.breakBefore === 'frame' && count) {
      frame++
      used = count = 0
    }
    if (preferred && run.length > 1) {
      const fits = fitsChain(records, options, run, heading, page, pages.length - 1, frame, count, used)
      let end = run.length
      for (let i = 0; i < run.length - 1; i++) {
        const item = run[i]!
        if (item.spec.keepWithNext || item.spec.repeatHeader) continue
        if (!fits && i + 1 < end) end = i + 1
        item.spec = { ...item.spec, keepWithNext: fits, preferKeepWithNext: false }
      }
      if (end < run.length) {
        const last = run[run.length - 1]!
        if (last.spec.preferKeepWithNext) last.spec = { ...last.spec, preferKeepWithNext: false }
        queued = run.splice(end).concat(queued.slice(offset))
        offset = 0
      }
    }
    if (entries) for (const entry of run) entries.push(entry)
    const origin = pages.length
    for (;;) {
      if (frame === page.master.frames.length) {
        if (sideBreak) throw new RangeError('Frame run at record ' + start + ' does not fit requested page ' + page.number)
        // Only the first page and the two facing masters can differ.
        if (pages.length - origin === 2) {
          throw new RangeError('Frame run at record ' + start + ' does not fit either page side')
        }
        page = sheet(options, pages.length)
        pages.push(page)
        frame = 0
        used = count = 0
      }
      const area = page.master.frames[frame]!
      const gap = area.gap ?? 0
      const repeat = count === 0 && heading && first.repeatHeader === undefined
      const from = repeat ? -1 : 0
      if (!fitsRun(records, options, run, heading, area, count, used)) {
        frame++
        used = count = 0
        continue
      }
      for (let i = from; i < run.length; i++) {
        const entry = i < 0 ? heading! : run[i]!
        if (count) used += gap
        const { index, height, spec } = entry
        const box: FramePlacement<T> = {
          record: records[index]!, index, frame, x: area.x, y: area.y + used, width: area.width, height,
        }
        if (i < 0) box.repeated = true
        else if (spec.repeatHeader !== undefined) heading = spec.repeatHeader ? entry : undefined
        page.items.push(box)
        used += height
        count++
      }
      break
    }
    start += run.length
  }
  if (entries) {
    const start = fill === 'balance' ? pages.length - 1 : 0
    for (let i = start; i < pages.length; i++) balance(pages[i]!, records, options, entries)
  }
  return pages
}

/** Draw measured items at their final positions in the frame chain. */
export function renderFrames<T>(pages: readonly FramePage<T>[], renderer: FrameRenderer<T>): RenderDocument {
  return renderPlacements(pages, renderer)
}
