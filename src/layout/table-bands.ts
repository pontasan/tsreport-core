/** A fixed-width column. Consecutive rows can share the same cell. */
export interface BandColumn<T> {
  width: number
  /** Number of columns occupied by a cell starting here, including this column. */
  columnSpan?: (record: T, index: number) => number
  /** Return true to join adjacent records. The index belongs to the second record. */
  merge?: (previous: T, current: T, index: number) => boolean
  /** Minimum height of the complete cell, including padding and borders. */
  measureHeight?: (first: T, width: number, index: number, rowSpan: number) => number
}

export interface TableBandOptions<T> {
  columns: readonly BandColumn<T>[]
  /** Minimum height of a single row before satisfying spanning cells. */
  rowHeight: number | ((record: T, index: number) => number)
  /** Use the smallest common row height in each connected band instead of earliest edges. */
  rowSizing?: 'earliest' | 'uniform'
  direction?: 'ltr' | 'rtl'
}

export interface BandCell<T> {
  record: T
  index: number
  column: number
  rowSpan: number
  columnSpan: number
  x: number
  y: number
  width: number
  height: number
}

/** A maximal group connected by vertical spans, with no internal break opportunity. */
export interface TableBand<T> {
  start: number
  end: number
  width: number
  height: number
  /** Local boundaries from zero through the bottom edge. */
  edges: number[]
  cells: BandCell<T>[]
}

/** Derive atomic table bands in source order for pagination through linked frames. */
export function layoutTableBands<T>(records: readonly T[], options: TableBandOptions<T>): TableBand<T>[] {
  const { columns, rowHeight } = options
  const uniform = options.rowSizing === 'uniform'
  if (!columns.length) throw new RangeError('Table bands require columns')
  const origins: number[] = []
  let width = 0
  for (const column of columns) {
    origins.push(width)
    width += column.width
    if (!(column.width > 0) || !Number.isFinite(width)) {
      throw new RangeError('Invalid table band width at column ' + (origins.length - 1))
    }
  }
  if (options.direction === 'rtl') {
    for (let j = 0; j < columns.length; j++) origins[j] = width - (origins[j]! + columns[j]!.width)
  }
  const bands: TableBand<T>[] = []
  const open: (BandCell<T> | undefined)[] = []
  let start = 0
  let pitch = 0
  let edges = [0]
  let cells: BandCell<T>[] = []
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!
    const h = typeof rowHeight === 'number' ? rowHeight : rowHeight(record, i)
    if (!(h >= 0)) throw new RangeError('Invalid table band row height at record ' + i)
    const y = edges[i - start]!
    if (uniform) pitch = Math.max(pitch, h)
    let bottom = y + h
    let connected = false
    for (let j = 0; j < columns.length;) {
      const column = columns[j]!
      let cell = open[j]
      if (!cell) {
        const count = column.columnSpan ? column.columnSpan(record, i) : 1
        if (!Number.isInteger(count) || count < 1 || count > columns.length - j)
          throw new RangeError('Invalid table band column span at record ' + i + ', column ' + j)
        let extent = column.width
        // Open ranges are disjoint. The scan visits their first columns in
        // logical order, so a new span may not cover another open origin.
        for (let k = j + 1; k < j + count; k++) {
          if (open[k]) throw new RangeError('Overlapping table band cells at record ' + i + ', column ' + k)
          extent += columns[k]!.width
        }
        const x = origins[options.direction === 'rtl' ? j + count - 1 : j]!
        cell = { record, index: i, column: j, rowSpan: 1, columnSpan: count, x, y, width: extent, height: 0 }
        cells.push(cell)
      }
      if (i + 1 < records.length && column.merge?.(record, records[i + 1]!, i + 1)) {
        open[j] = cell
        cell.rowSpan++
        connected = true
      } else {
        open[j] = undefined
        if (column.measureHeight) {
          const min = column.measureHeight(cell.record, cell.width, cell.index, cell.rowSpan)
          if (!(min >= 0)) throw new RangeError('Invalid table band cell height at record ' + cell.index + ', column ' + j)
          if (uniform) pitch = Math.max(pitch, min / cell.rowSpan)
          else bottom = Math.max(bottom, cell.y + min)
        }
      }
      j += cell.columnSpan
    }
    // Each constraint ends at this edge and refers to an earlier edge.
    // Taking their maximum gives the earliest feasible edge by induction.
    if (!Number.isFinite(bottom)) throw new RangeError('Nonfinite table band depth at record ' + i)
    edges.push(bottom)
    if (connected) continue
    if (uniform) {
      // Every row minimum and every cell minimum divided by its span
      // bounds the common pitch. The largest bound satisfies them all.
      bottom = pitch * (i + 1 - start)
      if (!Number.isFinite(bottom)) throw new RangeError('Nonfinite table band depth at record ' + i)
      for (let j = 1; j < edges.length; j++) edges[j] = j * pitch
      for (const cell of cells) {
        cell.y = (cell.index - start) * pitch
        cell.height = cell.rowSpan * pitch
      }
      pitch = 0
    } else {
      for (const cell of cells) cell.height = edges[cell.index - start + cell.rowSpan]! - cell.y
    }
    bands.push({ start, end: i + 1, width, height: bottom, edges, cells })
    start = i + 1
    edges = [0]
    cells = []
  }
  return bands
}
