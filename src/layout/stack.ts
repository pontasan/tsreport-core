/** Place measured boxes in a row or column without resizing their contents. */
export type StackPacking = 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly'

export type StackAlign = 'start' | 'center' | 'end' | 'baseline'

export interface StackItem {
  width: number
  height: number
  /** Distance from the top of a box to its text baseline. */
  baseline?: number
  align?: StackAlign
  /** Main-axis margins, in points or an equal share of this line's remaining space. */
  marginBefore?: number | 'auto'
  marginAfter?: number | 'auto'
  keepWithNext?: boolean
  breakBefore?: boolean
}

export interface StackOptions {
  direction?: 'row' | 'row-reverse' | 'column' | 'column-reverse'
  width?: number
  height?: number
  gap?: number
  lineGap?: number
  wrap?: boolean
  /** Distribution along each line. */
  justify?: StackPacking
  /** Alignment across the line. Baseline alignment requires a row and a baseline on each participating item. */
  align?: StackAlign
  /** Distribution of complete lines when wrapping is enabled. */
  alignContent?: StackPacking
  overflow?: 'error' | 'visible'
}

export interface StackPlacement {
  index: number
  line: number
  x: number
  y: number
  width: number
  height: number
}

export interface StackLayout {
  width: number
  height: number
  requiredWidth: number
  requiredHeight: number
  lineCount: number
  items: StackPlacement[]
}

interface Line {
  start: number
  end: number
  length: number
  thickness: number
  above: number
  automatic: number
}

export function distribution(count: number, free: number, mode: StackPacking): [number, number] {
  if (free <= 0 || count === 0) return [0, 0]
  switch (mode) {
    case 'start': return [0, 0]
    case 'center': return [free / 2, 0]
    case 'end': return [free, 0]
    case 'space-between': return [0, count > 1 ? free / (count - 1) : 0]
    case 'space-around': return [free / (2 * count), free / count]
    case 'space-evenly': return [free / (count + 1), free / (count + 1)]
  }
}

function dimension(value: number): boolean {
  return Number.isFinite(value) && value >= 0
}

// Accumulating several point measurements can put an exact fit a few ULPs over the edge.
export function exceeds(size: number, limit: number, count: number): boolean {
  return size - limit > Number.EPSILON * limit * count
}

/** Wrap intact runs first, then distribute the remaining space without changing source order. */
export function layoutStack(items: readonly StackItem[], options: StackOptions = {}): StackLayout {
  const { direction = 'row', gap = 0, lineGap = 0, align = 'start', justify = 'start' } = options
  const row = direction === 'row' || direction === 'row-reverse'
  const reverse = direction === 'row-reverse' || direction === 'column-reverse'
  if (!dimension(gap) || !dimension(lineGap) ||
      !dimension(options.width ?? 0) || !dimension(options.height ?? 0)) {
    throw new RangeError('Invalid stack dimensions')
  }
  const limit = row ? options.width : options.height
  const main = row ? 'width' : 'height'
  const cross = row ? 'height' : 'width'
  const lines: Line[] = []
  let line: Line | undefined
  let below = 0
  let maxLength = 0
  for (let i = 0; i < items.length;) {
    const start = i
    const forced = items[i]!.breakBefore
    let length = 0
    let automatic = 0
    let aboveRun = 0
    let belowRun = 0
    let thickness = 0
    do {
      const item = items[i]!
      if (!dimension(item.width) || !dimension(item.height)) throw new RangeError('Invalid stack item ' + i)
      if (item.breakBefore && (!options.wrap || i !== start)) {
        throw new Error('Incompatible stack break at item ' + i)
      }
      if ((item.align ?? align) === 'baseline') {
        const base = item.baseline
        if (!row || base === undefined || !dimension(base) || base > item.height) {
          throw new RangeError('Invalid stack baseline at item ' + i)
        }
        aboveRun = Math.max(aboveRun, base)
        belowRun = Math.max(belowRun, item.height - base)
      } else {
        thickness = Math.max(thickness, item[cross])
      }
      const { marginBefore: before = 0, marginAfter: after = 0 } = item
      if ((before !== 'auto' && !dimension(before)) || (after !== 'auto' && !dimension(after))) {
        throw new RangeError('Invalid stack margin at item ' + i)
      }
      length += (i === start ? 0 : gap) + item[main]
      if (before === 'auto') automatic++
      else length += before
      if (after === 'auto') automatic++
      else length += after
      i++
    } while (i < items.length && items[i - 1]!.keepWithNext)

    if (!line || forced || (options.wrap && limit !== undefined &&
        exceeds(line.length + gap + length, limit, 2 * (i - line.start)))) {
      line = { start, end: i, length, thickness: 0, above: 0, automatic }
      lines.push(line)
      below = 0
    } else {
      line.end = i
      line.length += gap + length
      line.automatic += automatic
    }
    line.above = Math.max(line.above, aboveRun)
    below = Math.max(below, belowRun)
    line.thickness = Math.max(line.thickness, thickness, line.above + below)
    maxLength = Math.max(maxLength, line.length)
  }
  let depth = Math.max(0, lines.length - 1) * lineGap
  for (const current of lines) depth += current.thickness
  const requiredWidth = row ? maxLength : depth
  const requiredHeight = row ? depth : maxLength
  if (!Number.isFinite(requiredWidth) || !Number.isFinite(requiredHeight)) {
    throw new RangeError('Invalid stack extent')
  }
  const width = options.width ?? requiredWidth
  const height = options.height ?? requiredHeight
  if (options.overflow !== 'visible' && (exceeds(requiredWidth, width, 2 * items.length) ||
      exceeds(requiredHeight, height, 2 * items.length))) {
    throw new RangeError('Stack requires ' + requiredWidth + ' by ' + requiredHeight + ' points')
  }
  const length = row ? width : height
  const across = row ? height : width
  const [first, between] = distribution(lines.length, across - depth, options.wrap ? options.alignContent ?? 'start' : 'start')
  let offset = first
  const placements: StackPlacement[] = []
  for (let n = 0; n < lines.length; n++) {
    const current = lines[n]!
    const thickness = options.wrap ? current.thickness : Math.max(current.thickness, across)
    const free = length - current.length
    const share = current.automatic ? Math.max(0, free) / current.automatic : 0
    const [leading, extra] = distribution(current.end - current.start, current.automatic ? 0 : free, justify)
    let cursor = leading
    for (let i = current.start; i < current.end; i++) {
      const item = items[i]!
      const { marginBefore: before = 0, marginAfter: after = 0 } = item
      cursor += before === 'auto' ? share : before
      const position = reverse ? length - cursor - item[main] : cursor
      let shift = offset
      switch (item.align ?? align) {
        case 'center': shift += (thickness - item[cross]) / 2; break
        case 'end': shift += thickness - item[cross]; break
        case 'baseline': shift += current.above - item.baseline!; break
      }
      placements.push({
        index: i, line: n, x: row ? position : shift, y: row ? shift : position,
        width: item.width, height: item.height,
      })
      cursor += item[main] + gap + extra + (after === 'auto' ? share : after)
    }
    offset += thickness + lineGap + between
  }
  return { width, height, requiredWidth, requiredHeight, lineCount: lines.length, items: placements }
}
