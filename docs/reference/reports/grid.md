---
type: reference
title: "Paginate records on a grid"
description: "Plan repeated items across rows, columns and facing pages, then render them in local coordinates."
package_version: "1.1.0"
---

# Paginate records on a grid

Added in 1.1.0 (`inferGridMaster`, `layoutGrid` and `renderGrid`). Use [flowLayout](blocks.md) for stacked variable-height blocks or [createReport](create.md) for template expressions.

1. Pass one ordered list to `layoutGrid`. Supply a page master in points. Omitted margins and gaps are zero. By default the usable width minus the gaps is divided equally among columns, and likewise for rows. Spans include intermediate gaps.
2. Check `page.items` for placement and `cell.index` for source identity. `row` and `column` start at zero at the physical top left even in RTL. Row order fills across then down. Column order fills down then across. RTL reverses horizontal progression. Defaults are row order, LTR, left binding and page 1 on the right.
3. `first` overrides the first physical page, then `left` or `right` overrides `master`. A master callback receives the displayed page number and physical side. Right binding places odd pages on the left. Reserve cells for art or fixed content with `reserved`. Draw the art in `background` or `foreground`.
4. Use `keepWithNext: 'track'` to keep a heading with its next record on the same row in row order or same column in column order. Use `'page'` to keep them on one page. Linked items move together. `breakBefore` starts a fresh track, page or requested side, adding a blank page when required. A break on a fresh track or page consumes no extra space. Empty input gives no pages. Incompatible breaks, invalid spans or a chain too large for the next empty page throw. Oversized items never split. Earlier holes are left empty.
5. Set `repeatHeader: true` on a section heading record, usually together with `keepWithNext`. On continuation pages the heading takes space before the first detail and has `repeated: true` and its original source index. Set `repeatHeader: false` on the first record outside the section, or start a new heading with `true`. For totals, exclude repeated copies. A blank facing page has no items.
6. For variable-height records, pass `measureHeight(record, width, index)`. Return a finite nonnegative minimum height in points, including any padding. The width includes spanned columns and their internal gaps. Measure with the same typography as in `content`. The grid uses the fewest whole rows that fit, including internal row gaps and respecting `rowSpan` as a minimum. For example, 63 pt needs three 30 pt rows when the gap is 2 pt. A placement attempt on a different width remeasures the record. Keep measurements deterministic and free of side effects. With a fixed grid pitch, a single item taller than a fresh page still throws.
7. Use `pagination: 'compact'` to consider page breaks between all unlinked runs. The planner first minimizes the number of physical pages including blank sides, then minimizes copies of repeated headings. It next minimizes the sum returned by `pagePenalty`, if supplied. Ties keep the most source records on the earliest page where the plans differ. This can move a whole section to a fresh page. Within a page the first available position still wins. Hard breaks, reservations, measurements and keep chains apply on every trial. Link a heading to the first one or more details with `keepWithNext` to prevent isolated headings. The default `'auto'` fills each page sequentially. Compact planning evaluates more placements, especially with a page-dependent master callback. Prefer static masters and side overrides for long books when they express the same layout.
8. For side-by-side panels whose rows share captions, return `trackLabels: panel.rows.map(row => row.caption)` from `item`. All records on a track must agree at every shared index. For example, `['S', 'M']` can share a track with `['S', 'M', 'L']`. A following `['S', 'L']` needs a new track. Comparison uses exact strings. Missing or empty arrays impose no constraints. Spans apply the same sequence to every occupied track. With column order, a track is a column. The rule only restricts placement. Supply aligned inner row sizes and draw the captions in `content`.
9. `renderGrid` invokes `content` once per placement with cell-local coordinates. Decorations use page coordinates and receive the total physical page count. Supply image bytes via `images`. Clipping defaults to false. Check [preflight](preflight.md) and [render to PDF](../../output/pdf.md). After data changes rerun both steps.

```ts
import { layoutGrid, renderGrid } from 'tsreport-core'

const items = [{ color: '#204060' }, { color: '#308850' }, { color: '#703020' }]
const pages = layoutGrid(items, {
  master: { width: 210, height: 100, rows: 2, columns: 2, columnGap: 10 },
  item: (_, i) => i === 1 ? { keepWithNext: 'track' } : {},
})
const doc = renderGrid(pages, {
  content: ({ record, width, height }) => [
    { type: 'rect', x: 0, y: 0, width, height, fill: record.color },
  ],
})
// The linked pair occupies row 1 at x = 0 and 110, y = 50.
const catalog = layoutGrid(['a', 'b', 'c', 'd', 'title', 'e', 'f'], {
  master: { width: 300, height: 200, columns: 3, rows: 2 },
  pagination: 'compact',
  item: value => value === 'title' ? { repeatHeader: true, keepWithNext: 'track' } : {},
})
// Both plans need two pages. Compact starts the title on page 2 and avoids a copy.
```

## Starting on a page side

Use `breakBefore: 'recto'` to start a chapter on an odd page number or `'verso'` for an even number. Left binding puts rectos on the right and versos on the left. Right binding reverses these physical sides. Use `'left'` or `'right'` to require a physical side in either binding. A side break on the first record can leave the starting page blank. Later breaks leave the occupied page and insert a blank if needed. Blank pages count towards pagination and receive the page decoration callbacks. Check `page.items.length` before drawing running content.

Both automatic and compact pagination honor the side. The incoming named master also applies to any inserted blank. A page penalty cannot override the break.

## Change masters with the content

Supply `namedMasters` and set `masterName` on each record using a named design. Names are nonempty, case-sensitive strings resolved against own properties. Adjacent records on the same master may share space. Changing the name, including returning to the unnamed design, starts a page and clears a running heading. A keep chain cannot cross this boundary. Missing names and conflicting keeps throw. Named designs override `first`, `left` and `right`. Use a function for a named design whose margins depend on the page side. A required blank page uses the incoming design.

```ts
import { layoutGrid, type GridMaster } from 'tsreport-core'

const list: GridMaster = { width: 400, height: 600, rows: 4, columns: 2 }
const pages = layoutGrid(['item', 'chart', 'chart', 'item'], {
  master: list,
  namedMasters: { figures: { ...list, columns: 1, rows: 2 } },
  item: value => value === 'chart' ? { masterName: 'figures' } : {},
})
// Three pages. Only pages[1].masterName is 'figures'.
```

A named master callback receives `(pageNumber, side, opening)`. Use `opening` to reserve artwork only on the first sheet of a contiguous run of that name. It is true at the start of the book or after a name change, even when returning to an earlier name. A required blank uses the incoming selection without consuming it. A forced page break within a run keeps the continuation design. Repeated headings also use the continuation design. Check `page.items.length` before painting artwork on a blank.

```ts
import { layoutGrid } from 'tsreport-core'

const body = { width: 200, height: 120, columns: 2, rows: 1 }
const sheets = layoutGrid(['intro', 'detail', 'detail', 'detail'], {
  master: body,
  item: kind => ({ masterName: kind }),
  namedMasters: {
    intro: body,
    detail: (_, side, opening) => opening
      ? { ...body, reserved: [{ row: 0, column: side === 'left' ? 0 : 1 }] }
      : body,
  },
})
// The second sheet reserves the left slot. Both slots are available on the third.
```

The same rules apply to compact pagination. A function can be evaluated for a candidate page that does not appear in the result. Keep it deterministic. Read `page.masterName` and `page.master` in the renderer or penalty function.

## Use unequal tracks

Use `columnWeights` and `rowWeights` to divide the space remaining after margins and gaps. Give one positive, finite weight per track, with a finite sum. The arrays follow physical left-to-right and top-to-bottom order even when the records flow from the right or down columns. Omit either array for equal tracks on that axis. Weights are ratios, in contrast to the gap and margin distances in points. A multi-track item includes the intervening gaps. Each candidate uses the width at that column and the smallest sufficient span from its starting row. If no such span fits, the search advances in reading order. A narrow column can be skipped even on a fresh page.

```ts
import { layoutGrid } from 'tsreport-core'

const [sheet] = layoutGrid([45], {
  master: { width: 124, height: 62, columns: 2, rows: 2,
    columnGap: 4, rowGap: 2, columnWeights: [1, 2], rowWeights: [1, 2] },
  measureHeight: (units, width) => Math.ceil(units / width) * 35,
})
// 40 pt needs 70 pt of height. The 80 pt column fits in two rows.
// sheet!.items[0] has x 44, y 0, width 80 and height 62.
```

## Span enough columns for an item

For both minimum width and measured height, a difference of up to eight times machine epsilon relative to the available span counts as a fit. Returned box dimensions retain their calculated precision.

Use `columnSpan: 'all'` for a full-width heading, `rowSpan: 'all'` for a full-height sidebar, or both for a full sheet. Spans resolve against the selected master on each placement attempt, including repeated headings on a different master. They cover the entire physical axis inside the margins, including internal gaps. A partially occupied row cannot take a full-width item. Reserved cells still block placement. The scan advances without rearranging earlier records. Minimum width and measured height still apply. Returned spans are positive integers.

Return `minWidth` in points from `item`. Include padding and borders. The value must be finite and nonnegative. At each possible leading edge, the planner uses the fewest complete columns whose combined width, including internal gaps, reaches that minimum and respects `columnSpan`. It then calls `measureHeight` with that width. It does not widen a box just to reduce wrapping. An occupied span, reservation or insufficient remaining width advances the search. A kept group that cannot fit an empty page throws.

```ts
import { layoutGrid } from 'tsreport-core'

const pages = layoutGrid([1, 2, 3], {
  master: { width: 280, height: 160, columns: 3, rows: 2, columnGap: 5 },
  item: variants => ({ minWidth: variants * 90 }),
})
// Widths are 90, 185 and 280. The last record starts the second row.
```

## Score alternative breaks

`pagePenalty(page, isLast)` requires `pagination: 'compact'`. Return a finite nonnegative number, keeping the accumulated sum finite. The planner scores nonempty candidate pages, including tentative placements and repeated headings. It skips blank sides. `isLast` is true when the candidate consumes the remaining input. Read the physical side, number, master and placements without mutating them. The items array is a snapshot. Its entries, records and master are shared. Keep the callback deterministic and free of side effects. The planner may discard candidates without scoring them. Scoring incurs an array copy per evaluated candidate.

For example, penalize the square of unused capacity on uniform pages. Seven single-cell items on two six-cell pages then split four and three. The default tie break would put six on the first page. If items span cells or the master reserves space, count occupied and reserved cells explicitly.

```ts
import { layoutGrid } from 'tsreport-core'

const pages = layoutGrid([1, 2, 3, 4, 5, 6, 7], {
  master: { width: 300, height: 200, columns: 3, rows: 2 },
  pagination: 'compact',
  pagePenalty: page => (page.master.columns * page.master.rows - page.items.length) ** 2,
})
```

## Derive a master from horizontal rules

Call `inferGridMaster` on the horizontal strokes of one complete blank grid converted to top-left page coordinates in points. Supply both outer boundaries and every row division. For each boundary give one continuous line per column or its component segments. Omit decorations and other tables. Each visible gutter must exceed the tolerance. A line across the entire width defines one column even when vertical strokes cross it.

```ts
import { inferGridMaster, layoutGrid, type GridRule } from 'tsreport-core'

const rules: GridRule[] = [10, 42, 74].flatMap(y => [
  { x: 10, y, width: 60 }, { x: 80, y, width: 60 }
])
const master = inferGridMaster(rules, { width: 150, height: 84 }, 0.01)
const pages = layoutGrid(['A', 'B', 'C', 'D', 'E'], { master })
// Two rows and two columns. E starts a second page.
```

The finite nonnegative tolerance is in points. Each level includes segments within that distance of its first y. Overlapping or touching segments and gaps up to that distance merge. Each column's left and right edges must each agree across all levels within tolerance. The estimate uses the midpoint of the observed extremes. Gutters must fit one common mean gap within tolerance, including cumulative drift. Row and column sizes use equal tracks when the cumulative differences from equal sizes fit within tolerance. Otherwise the measured sizes become weights. The result has no row gap. Set `order`, `direction` and reservations separately.

Invalid dimensions, off-page or nonpositive segments, fewer than two levels and inconsistent columns or gutters throw `RangeError`. An entirely absent row boundary is indistinguishable from a taller row. Check the returned counts against any known constraints. The function takes geometry only. It does not extract strokes, identify records or decide the reading order.

## Runtime exports

### inferGridMaster

```text
function inferGridMaster(rules: readonly GridRule[], page: { width: number; height: number; }, tolerance: number): GridMaster;
```

### layoutGrid

```text
function layoutGrid<T>(records: readonly T[], options: GridOptions<T>): GridPage<T>[];
```

### renderGrid

```text
function renderGrid<T>(pages: readonly GridPage<T>[], renderer: GridRenderer<T>): RenderDocument;
```

## Type-only exports

### GridRule

```text
interface GridRule {
  x: number;
  y: number;
  width: number;
}
```

### GridArea

```text
interface GridArea {
  /** Physical, zero-based coordinates from the top left. */
  row: number;
  column: number;
  rowSpan?: number;
  columnSpan?: number;
}
```

### GridMaster

```text
interface GridMaster {
  width: number;
  height: number;
  margins?: Partial<Margins>;
  rows: number;
  columns: number;
  rowWeights?: readonly number[];
  columnWeights?: readonly number[];
  rowGap?: number;
  columnGap?: number;
  /** A track is a row in row order and a column in column order. */
  order?: 'row' | 'column';
  direction?: 'ltr' | 'rtl';
  reserved?: readonly GridArea[];
}
```

### GridItem

```text
interface GridItem {
  minWidth?: number;
  /** Use the named master on every page carrying this record. */
  masterName?: string;
  rowSpan?: number | 'all';
  columnSpan?: number | 'all';
  breakBefore?: 'track' | 'page' | 'left' | 'right' | 'recto' | 'verso';
  keepWithNext?: 'track' | 'page';
  /** Ordered labels shared by each occupied track. Common positions must match. */
  trackLabels?: readonly string[];
  /** True starts a repeated heading. False ends repetition before this record. */
  repeatHeader?: boolean;
}
```

### GridOptions

```text
interface GridOptions<T> {
  /** Compact mode minimizes page count, then repeated headings, then penalties, then favors fuller earlier pages. */
  pagination?: 'auto' | 'compact';
  /** Compact mode sums nonnegative penalties for nonempty candidate pages after comparing heading copies. */
  pagePenalty?: (page: GridPage<T>, isLast: boolean) => number;
  master: GridMaster | ((pageNumber: number, side: 'left' | 'right') => GridMaster);
  /** Explicit names select these masters instead of the default and its side overrides. */
  namedMasters?: Readonly<Record<string, GridMaster | ((pageNumber: number, side: 'left' | 'right', opening: boolean) => GridMaster)>>;
  first?: GridMaster;
  left?: GridMaster;
  right?: GridMaster;
  startPageNumber?: number;
  binding?: 'left' | 'right';
  item?: (record: T, index: number) => GridItem;
  /** Minimum height in points at the spanned width. Recomputed when the width changes. */
  measureHeight?: (record: T, width: number, index: number) => number;
}
```

### GridPlacement

```text
interface GridPlacement<T> {
  record: T;
  index: number;
  /** True only on a continuation copy. The source index stays unchanged. */
  repeated?: true;
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### GridPage

```text
interface GridPage<T> {
  number: number;
  side: 'left' | 'right';
  master: GridMaster;
  masterName?: string;
  items: GridPlacement<T>[];
}
```

### GridRenderer

```text
interface GridRenderer<T> {
  /** Return nodes in cell-local coordinates. */
  content: (placement: GridPlacement<T>, page: GridPage<T>) => RenderNode[];
  background?: (page: GridPage<T>, pageCount: number) => RenderNode[];
  foreground?: (page: GridPage<T>, pageCount: number) => RenderNode[];
  clip?: boolean;
  images?: RenderDocument['images'];
}
```
