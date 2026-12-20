---
type: reference
title: "Merge adjacent table records"
description: "Build measured row and column spans and legal page breaks for fixed-width tables."
package_version: "1.1.0"
---

# Merge adjacent table records

Added in 1.1.0 (`layoutTableBands`). Use this planner for data-dependent rectangular merges and fixed column widths in points. For explicit row and column spans in a table definition see [layoutTable](tables.md).

* Keep input in display order. For each column, `merge(previous, current, index)` joins the adjacent pair when true. Include parent group identity in the comparison when equal values in different groups must remain separate. With no predicate each row has a separate cell. The first record represents the merged content.
* `columnSpan(record, index)` returns the positive integer number of columns starting here, default 1. It is called only at the start of a new cell. Its width is the sum of those columns. The leading logical column owns the rectangle, including `merge` and `measureHeight`. No callbacks run for covered columns. A vertical continuation retains the same horizontal span. Spanning beyond the last column or into a continuing cell throws. In right-to-left layout the span extends toward the left.
* The planner calls `measureHeight` once per cell after it knows the span. Include padding, borders and all measured lines. Use `index` and `rowSpan` to inspect all contributing records. Omit this callback for a zero minimum. Each row also has a minimum `rowHeight`. By default (`rowSizing: 'earliest'`), each bottom edge is the earliest that meets every constraint ending there. Extra height goes into the last row of the span. Overlapping spans in different columns can share that space.
* Choose `rowSizing: 'uniform'` for equally spaced alternatives under a shared label. Within each connected band the row height is the maximum of the row minima and each measured cell minimum divided by its row span. A 36 pt label spanning four 6 pt rows gives four 9 pt rows. A 12 pt single-row minimum in that band would instead require four 12 pt rows. An unconnected band starts a new calculation. This can increase total depth and move the band to the next frame. Use the returned band height for pagination.
* Each band contains all rows connected by merges. Its zero-based range is `[start, end)`. Edges start at zero within each band. Cells are ordered by starting record and then column, with absolute source indices and band-local positions. `direction: 'rtl'` puts column zero on the right. It preserves source order. Empty input produces no bands.
* Send each band as one record to [layoutFrames](frames.md). Use a frame at least as wide as the sum of column widths. Draw each cell once in `renderFrames`. Add a separate heading record with `repeatHeader: true` for recurring labels. A band cannot split. A run too tall for the available frames throws during pagination. Use [flow tables](../../development/enable.md) when you need to fragment tall cell contents.
* Supply at least one column. Widths must be positive and heights nonnegative. Nonfinite measurements and overflow throw. Rerun planning after changing records or widths. Time is proportional to rows times columns plus callback cost.

```ts
import { layoutTableBands, layoutFrames, renderFrames } from 'tsreport-core'

const rows = [{ group: 'A' }, { group: 'B' }, { group: 'B' }]
const bands = layoutTableBands(rows, {
  rowHeight: 10,
  columns: [
    { width: 30, columnSpan: r => r.group === 'A' ? 2 : 1, merge: (a, b) => a.group === b.group, measureHeight: () => 12 },
    { width: 60 },
  ],
})
const pages = layoutFrames(bands, {
  master: { width: 100, height: 30, frames: [{ x: 5, y: 5, width: 90, height: 20 }] },
  measureHeight: band => band.height,
})
const doc = renderFrames(pages, {
  content: ({ record }) => record.cells.map(({ x, y, width, height }) => ({
    type: 'rect', x, y, width, height, stroke: '#334455', strokeWidth: 0.5,
  })),
})
// The single cell on page one spans both columns. Page two contains the 20 pt merged cell and two 10 pt cells.
```


## Runtime exports

### layoutTableBands

```text
function layoutTableBands<T>(records: readonly T[], options: TableBandOptions<T>): TableBand<T>[];
```

## Type-only exports

### BandColumn

```text
interface BandColumn<T> {
    width: number;
    columnSpan?: (record: T, index: number) => number;
    merge?: (previous: T, current: T, index: number) => boolean;
    measureHeight?: (first: T, width: number, index: number, rowSpan: number) => number;
}
```

### TableBandOptions

```text
interface TableBandOptions<T> {
    columns: readonly BandColumn<T>[];
    rowHeight: number | ((record: T, index: number) => number);
    rowSizing?: 'earliest' | 'uniform';
    direction?: 'ltr' | 'rtl';
}
```

### BandCell

```text
interface BandCell<T> {
    record: T;
    index: number;
    column: number;
    rowSpan: number;
    columnSpan: number;
    x: number;
    y: number;
    width: number;
    height: number;
}
```

### TableBand

```text
interface TableBand<T> {
    start: number;
    end: number;
    width: number;
    height: number;
    edges: number[];
    cells: BandCell<T>[];
}
```
