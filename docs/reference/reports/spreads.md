---
type: reference
title: "Flow records over facing pages"
description: "Compose columns on two facing pages, span the spine, and split the final drawing into clipped page fragments."
package_version: "1.1.0"
---

# Flow records over facing pages

Added in 1.1.0 (`layoutSpreads` and `renderSpreads`). Use [linked frames](frames.md) for sequential flow through rectangles and [grids](grid.md) for equal-height tracks.

* A spread is a pair of equal-sized pages in points. Define nonoverlapping columns from physical left to right in the double-width region. A span includes internal column gaps. Leave space around the center for single-page items by choosing column edges. A spanning item covers that space.
* The first page number must be positive and even (default 2). Each occupied pair includes both pages in reading order, even when one stays blank. Empty input returns no pages. Left binding puts the even page on the left. Right binding puts it on the right and reverses ties for automatic placement. Column indices always count from zero on the physical left.
* Set `column` to pin an item. Otherwise the topmost fitting position wins. A span starts below all occupied tracks it touches. `gapBefore` adds space even at the top. `measureHeight` must return a positive finite value for each candidate width. A callback can run repeatedly. Use pure measurements and include all padding.
* `keepWithNext` makes a spread indivisible between two records. The planner searches alternate columns within a linked run before advancing to the next pair. Long runs of automatic choices can require exponential search. Pin known columns. Earlier runs remain fixed. `breakBefore: 'spread'` starts a fresh pair. A conflicting forced break, invalid geometry or a run too tall on a fresh pair throws.
* Each page gets one placement for each visible part. `index` identifies the original record. `x`, `y`, `width` and `height` are page-local. Draw in the full item's coordinate system. The renderer translates by `-offset` and clips to the visible width. Only emit text and interactive content for the fragment it belongs to. Clipping alone can leave extractable text outside the visible area. Decorations receive physical pages. Use page numbers from the plan for [index references](subject-index.md).

```ts
import { layoutSpreads, renderSpreads } from 'tsreport-core'

const pages = layoutSpreads([20, 15, 10], {
  master: {
    width: 100, height: 80, top: 8, bottom: 8,
    columns: [{ x: 5, width: 90 }, { x: 105, width: 90 }],
  },
  item: (_, i) => i === 0 ? { columnSpan: 2 } : {},
  measureHeight: h => h,
})
const doc = renderSpreads(pages, {
  content: p => [{ type: 'rect', x: 0, y: 0, width: p.fullWidth, height: p.height, fill: '#125683' }],
})
// The first record uses two fragments of 95 pt. The others start at y = 28.
```

## Runtime exports

### layoutSpreads

```text
function layoutSpreads<T>(records: readonly T[], options: SpreadOptions<T>): SpreadPage<T>[];
```

### renderSpreads

```text
function renderSpreads<T>(pages: readonly SpreadPage<T>[], renderer: SpreadRenderer<T>): RenderDocument;
```

## Type-only exports

### SpreadMaster

```text
interface SpreadMaster {
    width: number;
    height: number;
    top?: number;
    bottom?: number;
    columns: readonly {
        x: number;
        width: number;
    }[];
}
```

### SpreadItem

```text
interface SpreadItem {
    column?: number;
    columnSpan?: number;
    gapBefore?: number;
    breakBefore?: 'spread';
    keepWithNext?: boolean;
}
```

### SpreadOptions

```text
interface SpreadOptions<T> {
    master: SpreadMaster;
    binding?: 'left' | 'right';
    startPageNumber?: number;
    item?: (record: T, index: number) => SpreadItem;
    measureHeight: (record: T, width: number, index: number) => number;
}
```

### SpreadPlacement

```text
interface SpreadPlacement<T> {
    record: T;
    index: number;
    column: number;
    columnSpan: number;
    x: number;
    y: number;
    width: number;
    height: number;
    offset: number;
    fullWidth: number;
}
```

### SpreadPage

```text
interface SpreadPage<T> {
    number: number;
    side: 'left' | 'right';
    master: SpreadMaster;
    items: SpreadPlacement<T>[];
}
```

### SpreadRenderer

```text
interface SpreadRenderer<T> {
    content: (placement: SpreadPlacement<T>, page: SpreadPage<T>) => RenderNode[];
    background?: (page: SpreadPage<T>, pageCount: number) => RenderNode[];
    foreground?: (page: SpreadPage<T>, pageCount: number) => RenderNode[];
    images?: RenderDocument['images'];
}
```
