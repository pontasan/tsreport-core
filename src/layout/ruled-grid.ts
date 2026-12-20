import type { GridMaster } from './grid.js'

/** A selected horizontal rule segment, in page points from the top left. */
export interface GridRule {
  x: number
  y: number
  width: number
}

interface Interval {
  left: number
  right: number
}

function merge(segments: GridRule[], tolerance: number): Interval[] {
  segments.sort((a, b) => a.x - b.x)
  const result: Interval[] = []
  for (const { x, width } of segments) {
    const last = result[result.length - 1]
    if (last && x - last.right <= tolerance) last.right = Math.max(last.right, x + width)
    else result.push({ left: x, right: x + width })
  }
  return result
}

function weights(sizes: number[], tolerance: number): number[] | undefined {
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length
  // Limit accumulated drift at every edge, including long runs of near-equal tracks.
  let delta = 0
  for (const size of sizes) {
    delta += size - mean
    if (Math.abs(delta) > tolerance) return sizes
  }
  return undefined
}

/** Infer a reusable grid from complete row boundaries. No records or page breaks are inferred. */
export function inferGridMaster(
  rules: readonly GridRule[], page: { width: number, height: number }, tolerance: number,
): GridMaster {
  const { width, height } = page
  if (!(width > 0 && height > 0 && tolerance >= 0) ||
      !Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(tolerance)) {
    throw new RangeError('Expected positive page dimensions and a nonnegative finite tolerance')
  }
  for (const r of rules) {
    if (!(r.width > 0 && r.x >= 0 && r.x + r.width > r.x && r.x + r.width <= width && r.y >= 0 && r.y <= height)) {
      throw new RangeError('Grid rule must have positive width and lie on the page')
    }
  }
  const ordered = rules.slice().sort((a, b) => a.y - b.y)
  const boundaries: number[] = []
  const bands: Interval[][] = []
  for (let i = 0; i < ordered.length;) {
    const start = i
    const y = ordered[i++]!.y
    while (i < ordered.length && ordered[i]!.y - y <= tolerance) i++
    boundaries.push(y + (ordered[i - 1]!.y - y) / 2)
    bands.push(merge(ordered.slice(start, i), tolerance))
  }
  if (bands.length < 2) throw new RangeError('Need at least two distinct grid boundaries')
  const columns = bands[0]!.length
  const edges: Interval[] = []
  for (const band of bands) {
    if (band.length !== columns) throw new RangeError('Incomplete grid boundary')
  }
  for (let j = 0; j < columns; j++) {
    let low = width, high = 0, endLow = width, endHigh = 0
    for (const band of bands) {
      const { left, right } = band[j]!
      low = Math.min(low, left)
      high = Math.max(high, left)
      endLow = Math.min(endLow, right)
      endHigh = Math.max(endHigh, right)
    }
    if (high - low > tolerance || endHigh - endLow > tolerance) throw new RangeError('Misaligned grid columns')
    edges.push({ left: low + (high - low) / 2, right: endLow + (endHigh - endLow) / 2 })
  }

  const left = edges[0]!.left
  const right = width - edges[columns - 1]!.right
  const top = boundaries[0]!
  const bottom = height - boundaries[boundaries.length - 1]!
  const heights = boundaries.slice(1).map((y, i) => y - boundaries[i]!)
  const widths = edges.map(e => e.right - e.left)
  const gaps = edges.slice(1).map((e, i) => e.left - edges[i]!.right)
  const columnGap = gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : 0
  let drift = 0
  for (const gap of gaps) {
    drift += gap - columnGap
    if (Math.abs(gap - columnGap) > tolerance || Math.abs(drift) > tolerance) {
      throw new RangeError('Grid columns require a common gutter')
    }
  }
  const result: GridMaster = {
    width, height, margins: { left, right, top, bottom }, rows: heights.length, columns, columnGap,
  }
  const rowWeights = weights(heights, tolerance)
  const columnWeights = weights(widths, tolerance)
  if (rowWeights) result.rowWeights = rowWeights
  if (columnWeights) result.columnWeights = columnWeights
  return result
}
