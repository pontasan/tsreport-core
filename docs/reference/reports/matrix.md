---
type: reference
title: "Paginate a keyed comparison matrix"
description: "Arrange multiple records per intersection and split the result over rows and columns."
package_version: "1.1.0"
---

# Paginate a keyed comparison matrix

Added in 1.1.0 (`layoutMatrix` and `renderMatrix`). Use [table bands](table-bands.md) for vertical merges or [a crosstab](../../elements/crosstab.md) for aggregated measures.

* To include options without records, pass the ordered `rows` and `columns` explicitly. Each axis must have unique keys under Map equality. Use the same object identity for object keys. Unknown keys throw. An empty axis produces no pages for empty input. With both axes present, even empty input produces all intersections.
* For a data-driven axis, pass `'auto'` for distinct keys in first occurrence order, or a comparator `(a, b) => number` to order them. A comparator must return a finite value and ties preserve discovery order. Equal sort ranks do not merge distinct keys. Sorted positions define the track indices before pagination. Each selector runs once per input record on a successful layout. Keep selectors pure. An inferred axis on empty input is empty.
* Combine the two modes independently, e.g. `rows: (a, b) => b - a` with a numeric length key and `columns: 'auto'` with a color key. Grouping, headers, keeps and breaks use the resulting axis order. Sorting changes track order only. If reading the options back, narrow each axis to an array before treating it as the resolved key list.
* Each intersection retains every record in input order with its original index. Cell content must handle an empty `entries` array. Each column has one positive finite width. For a variable row height, measure the tallest cell across all columns and include the stub content, padding and spacing inside each cell. All dimensions are in points. Rows and columns stay whole.
* The page master reserves margins, a top heading strip and a side stub strip. Margins and strips default to zero. The heading and stub repeat as reserved space by default. Use `background` or `foreground` to draw them from the current tracks and `headingY` and `stubX` in page coordinates. Draw cell content relative to the cell origin. Clipping defaults to false.
* Set `repeatStub: false` to reserve the side strip only on the first column band of each row band. For example, a 180 pt body including a 60 pt stub takes two 60 pt columns on the first sheet and three on each continuation. Set `repeatHeading: false` for the corresponding behavior on the first row band of each column band. Both default to true. These choices follow the band indices even with `pageOrder: 'down'`. A first group must fit with the strip present. A later group can move to a wider or taller continuation. Keeps and explicit breaks still apply.
* Draw from the returned `page.master`. On a sheet without a side strip the effective `stubWidth` is zero and `rowHeaders` is empty. Without a top strip the effective `headingHeight` is zero and `columnHeaders` is empty. In custom backgrounds skip drawing those labels on these sheets. Planning never mutates the supplied master.
* `rowGap` and `columnGap` are finite nonnegative distances between adjacent body tracks on one page. Both default to 0. Exclude these gutters from track sizes. They count inside a kept group and disappear at page breaks. No gap is added before the first track, after the last one, or beside a heading or stub.
* Use `columnPacking: 'stretch'` or `rowPacking: 'stretch'` to grow tracks. The requested sizes on that axis are minima. Breaks use these minima, gaps and keeps. Each band divides its remaining space equally among its tracks, including a single track on the last sheet. For example, two columns of 20 and 30 points with a 4 point gap in a 70 point body become 28 and 38 points. The row height callback receives the final cell widths across all horizontal bands, so wrapping can change vertical pagination. Row growth follows vertical break selection. Tracks never shrink.
* Other `rowPacking` (vertical) and `columnPacking` (horizontal) values use [StackPacking](stack.md) separately on each band. These modes preserve track sizes, declared gaps and break decisions. The default `start` leaves spare space at the end. `end` moves it to the start and `center` splits it between the edges. `space-between` adds equal space between tracks, `space-around` adds half that amount at each edge, and `space-evenly` adds equal amounts at the edges and between tracks. A single track stays at the start for `space-between` and centers for the other two spacing modes. In RTL the horizontal start is on the right. Header extents include any additional space between their tracks. Use `rowPacking: 'space-between'` to pin the first and last rows to the body edges while aligning intermediate rows across columns.
* Use `breakBeforeRow` or `breakBeforeColumn` for a section change. The predicate receives the first key and index of a keep group (or single track) and the zero-based current band on that axis. It runs only when that group fits the remaining space on a nonempty band. Returning true moves the whole group, without an extra gutter. A band number corresponds to a physical page offset only when the other axis fits in one band.
* Each axis is packed independently in order. Keep callbacks join adjacent tracks. A group too large for an empty body throws. A row has the same height on every horizontal continuation. `pageOrder: 'across'` (default) exhausts column bands first. Use `'down'` for row bands first. Both band indices start at zero. `direction: 'rtl'` puts the stub at the right and lays out columns toward the left. `mirrorMargins: true` swaps the left and right margins on even page numbers. The first page defaults to 1.
* Set `rowHeaders` and `columnHeaders` to arrays of grouping levels, outermost first. Each selector runs once per axis entry with its original index. Adjacent equal keys under Map equality form one header within their parent. Use a shared object or a primitive as the key. Separate runs with equal keys stay separate. Set `keepTogether: true` on a level to join the tracks of each run. This combines with explicit keeps and can cause an oversized group error.
* Page header fragments appear in level order and then axis order. Each lists the visible tracks, their combined physical extent including internal gaps, and whether the group continues before or after this band in logical order. Levels start at zero. On a right-to-left axis, `start` is still the left edge. The arrays are empty without grouping. Reserve enough space in the master and draw each level in the renderer. These descriptors do not emit structure tags.
* Planning materializes the Cartesian product of the two axes, including empty cells. For large independent sections supply separate inputs and advance the starting number by the preceding page count.

```ts
import { layoutMatrix, renderMatrix } from 'tsreport-core'

const pages = layoutMatrix([{ line: 'A', size: 'S' }, { line: 'A', size: 'S' }], {
  rows: ['A', 'B'], columns: ['S', 'M', 'L'],
  master: { width: 100, height: 80, stubWidth: 20, headingHeight: 10 },
  rowKey: t => t.line, columnKey: t => t.size,
  columnHeaders: [{ group: size => size === 'L' ? 'large' : 'standard', keepTogether: true }],
  columnWidth: 38, columnGap: 4, rowGap: 3,
  rowHeight: (_, cells) => 10 + 8 * Math.max(...cells.map(c => c.entries.length)),
})
const doc = renderMatrix(pages, {
  background: p => p.columnHeaders.map(c => ({
    type: 'rect', x: c.start, y: p.headingY, width: c.size, height: 10, fill: '#456789',
  })),
  content: c => c.entries.map((_, i) => ({
    type: 'rect', x: 2, y: 2 + 8 * i, width: c.width - 4, height: 6, fill: '#225588',
  })),
})
// Two pages. The first uses 38 + 4 + 38 points across, the next uses 38.
// Both use row heights of 26 and 10 with 3 points between rows.
```

## Runtime exports

### layoutMatrix

```text
function layoutMatrix<T, R, C>(records: readonly T[], options: MatrixOptions<T, R, C>): MatrixPage<T, R, C>[];
```

### renderMatrix

```text
function renderMatrix<T, R, C>(pages: readonly MatrixPage<T, R, C>[], renderer: MatrixRenderer<T, R, C>): RenderDocument;
```

## Type-only exports

### MatrixMaster

```text
interface MatrixMaster {
  width: number;
  height: number;
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  headingHeight?: number;
  stubWidth?: number;
}
```

### MatrixTrack

```text
interface MatrixTrack<K> {
  key: K;
  index: number;
  start: number;
  size: number;
}
```

### MatrixHeaderLevel

```text
interface MatrixHeaderLevel<K> {
  group: (key: K, index: number) => unknown;
  keepTogether?: boolean;
}
```

### MatrixHeader

```text
interface MatrixHeader<K> {
  level: number;
  key: unknown;
  tracks: readonly MatrixTrack<K>[];
  start: number;
  size: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}
```

### MatrixEntry

```text
interface MatrixEntry<T> {
  record: T;
  index: number;
}
```

### MatrixCell

```text
interface MatrixCell<T, R, C> {
  row: R;
  column: C;
  width: number;
  entries: readonly MatrixEntry<T>[];
}
```

### MatrixPlacement

```text
interface MatrixPlacement<T, R, C> extends MatrixCell<T, R, C> {
  x: number;
  y: number;
  height: number;
}
```

### MatrixOptions

```text
interface MatrixOptions<T, R, C> {
  master: MatrixMaster;
  mirrorMargins?: boolean;
  repeatStub?: boolean;
  repeatHeading?: boolean;
  startPageNumber?: number;
  /** Explicit keys, first occurrence order, or a stable comparator on distinct keys. */
  rows: readonly R[] | 'auto' | ((a: R, b: R) => number);
  /** Explicit keys, first occurrence order, or a stable comparator on distinct keys. */
  columns: readonly C[] | 'auto' | ((a: C, b: C) => number);
  rowKey: (record: T, index: number) => R;
  columnKey: (record: T, index: number) => C;
  columnWidth: number | ((key: C, index: number) => number);
  rowHeight: number | ((key: R, cells: readonly MatrixCell<T, R, C>[], index: number) => number);
  rowGap?: number;
  columnGap?: number;
  rowPacking?: StackPacking | 'stretch';
  columnPacking?: StackPacking | 'stretch';
  rowHeaders?: readonly MatrixHeaderLevel<R>[];
  columnHeaders?: readonly MatrixHeaderLevel<C>[];
  keepRowWithNext?: (key: R, index: number) => boolean;
  keepColumnWithNext?: (key: C, index: number) => boolean;
  breakBeforeRow?: (key: R, index: number, band: number) => boolean;
  breakBeforeColumn?: (key: C, index: number, band: number) => boolean;
  direction?: 'ltr' | 'rtl';
  pageOrder?: 'across' | 'down';
}
```

### MatrixPage

```text
interface MatrixPage<T, R, C> {
  number: number;
  master: MatrixMaster;
  rowBand: number;
  columnBand: number;
  rows: MatrixTrack<R>[];
  columns: MatrixTrack<C>[];
  rowHeaders: MatrixHeader<R>[];
  columnHeaders: MatrixHeader<C>[];
  headingY: number;
  stubX: number;
  items: MatrixPlacement<T, R, C>[];
}
```

### MatrixRenderer

```text
interface MatrixRenderer<T, R, C> {
  content: (cell: MatrixPlacement<T, R, C>, page: MatrixPage<T, R, C>) => RenderNode[];
  background?: (page: MatrixPage<T, R, C>, count: number) => RenderNode[];
  foreground?: (page: MatrixPage<T, R, C>, count: number) => RenderNode[];
  images?: RenderDocument['images'];
  clip?: boolean;
}
```
