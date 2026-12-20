---
type: reference
title: "Flow records through linked frames"
description: "Measure atomic blocks at each frame width, paginate across irregular page layouts and repeat headings."
package_version: "1.1.0"
---

# Flow records through linked frames

Added in 1.1.0 (`layoutFrames` and `renderFrames`). Use [grids](grid.md) for track spans, [measured boxes](stack.md) for row layout and [flowLayout](blocks.md) to split existing groups.

1. Define each page in points. List rectangular frames in reading order. Each frame must fit on the page. Its `gap` defaults to zero and only separates records within the frame. Avoid overlapping frames unless you intend to overlay content. The page number starts at 1. Left binding places odd numbers on the right. Set `binding: 'right'` to reverse the sides. `first` overrides the opening page, then `left` or `right` overrides `master`.
2. Supply a pure `measureHeight` that returns the finite, nonnegative height in points for the current width. A width change can trigger remeasurement. Each record is indivisible. For a table, pass the heading and each row as separate records. A row is as high as its tallest column. Pass empty input to get an empty page list.
3. `keepWithNext` joins consecutive records into one run. `repeatHeader: true` starts a heading and links it to its first record. Another heading replaces it. `repeatHeader: false` ends the heading before this record. An omitted value continues the heading, including after forced breaks. Each new frame repeats the active heading only when it fits with the incoming run. A trailing heading or a forced break inside a run throws.
   - Use `preferKeepWithNext: true` between consecutive group members to move a group intact when possible. The engine checks the remaining space, subsequent frames and up to two following pages at their own widths, including gaps and continuation headings. If no frame fits the entire chain, all preferred links in that chain are released before filling the current space. Required links and heading rules still apply. A forced break ends a preferred link. A group accepted intact stays together during balancing.
4. Use `breakBefore: 'frame'` to advance past an occupied frame or `'page'` to leave the current page. The engine tests the remaining frames and then up to two facing pages. A page skipped for insufficient space stays in the plan. An impossible run throws with the zero-based record index. Check the plan for unused areas and use [preflight](preflight.md) on the document.
5. Set `columnFill: 'balance'` to balance the last page, or `'balance-all'` to balance each page. The default `'auto'` fills frames sequentially. Pagination runs first. Balancing keeps every original record on its assigned page, then minimizes the largest occupied height across its frames. Heights include gaps and repeated headings, measured at the destination width. A frame can be skipped if another allocation fits better. Forced breaks and linked runs remain intact. Use a pure measurement function because balancing considers alternative widths. A record that cannot fit a frame remains indivisible.
6. Read `index` and `frame` as zero-based positions in the source and frame list. A repeated heading keeps the original index with `repeated: true`. Draw using placement-local coordinates. Background and foreground use page coordinates and receive the total physical page count. Clipping defaults to false. Rerun both calls after an edit.

```ts
import { layoutFrames, renderFrames } from 'tsreport-core'

const pages = layoutFrames([6, 12, 18], {
  master: {
    width: 100, height: 50,
    frames: [
      { x: 4, y: 8, width: 30, height: 30, gap: 2 },
      { x: 40, y: 4, width: 56, height: 42 },
    ],
  },
  item: (_, i) => i === 0 ? { repeatHeader: true } : {},
  measureHeight: height => height,
})
const doc = renderFrames(pages, {
  content: ({ width, height }) => [{ type: 'rect', x: 0, y: 0, width, height, fill: '#ddffee' }],
})
// The second frame contains the repeated 6 pt heading at y = 4 and the 18 pt item at y = 10.
const balanced = layoutFrames([12, 9, 8, 7], {
  master: pages[0]!.master,
  columnFill: 'balance',
  measureHeight: height => height,
})
// Two records per frame. The first depth includes a gap, 12 + 2 + 9 = 23 pt.
```

## Starting on a page side

Use `breakBefore: 'recto'` to start a chapter on an odd page number or `'verso'` for an even number. Left binding puts rectos on the right and versos on the left. Right binding reverses these physical sides. Use `'left'` or `'right'` to require a physical side in either binding. A side break on the first record can leave the starting page blank. Later breaks leave the occupied page and insert a blank if needed. Blank pages count towards pagination and receive the page decoration callbacks. Check `page.items.length` before drawing running content.

The first run must fit a frame on the requested page, including any repeated heading. A hard keep that makes this impossible throws. A preferred keep can split if its linked records would require another page. Later records resume normal flow. Balancing never moves the first run off the requested page.

## Runtime exports

### layoutFrames

```text
function layoutFrames<T>(records: readonly T[], options: FrameOptions<T>): FramePage<T>[];
```

### renderFrames

```text
function renderFrames<T>(pages: readonly FramePage<T>[], renderer: FrameRenderer<T>): RenderDocument;
```

## Type-only exports

### FrameArea

```text
interface FrameArea {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Vertical distance between consecutive items in this frame. */
  gap?: number;
}
```

### FrameMaster

```text
interface FrameMaster {
  width: number;
  height: number;
  /** Reading order is the array order, independent of physical coordinates. */
  frames: readonly FrameArea[];
}
```

### FrameItem

```text
interface FrameItem {
  breakBefore?: 'frame' | 'page' | 'left' | 'right' | 'recto' | 'verso';
  keepWithNext?: boolean;
  /** Link a group when it fits a reachable frame. Hard links remain mandatory. */
  preferKeepWithNext?: boolean;
  /** A heading stays with its first item. False ends repetition before this item. */
  repeatHeader?: boolean;
}
```

### FrameOptions

```text
interface FrameOptions<T> {
  master: FrameMaster;
  first?: FrameMaster;
  left?: FrameMaster;
  right?: FrameMaster;
  binding?: 'left' | 'right';
  startPageNumber?: number;
  /** Minimize the tallest occupied depth on the last page or on each page. */
  columnFill?: 'auto' | 'balance' | 'balance-all';
  item?: (record: T, index: number) => FrameItem;
  measureHeight: (record: T, width: number, index: number) => number;
}
```

### FramePlacement

```text
interface FramePlacement<T> {
  record: T;
  index: number;
  frame: number;
  repeated?: true;
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### FramePage

```text
interface FramePage<T> {
  number: number;
  side: 'left' | 'right';
  master: FrameMaster;
  items: FramePlacement<T>[];
}
```

### FrameRenderer

```text
interface FrameRenderer<T> {
  content: (placement: FramePlacement<T>, page: FramePage<T>) => RenderNode[];
  background?: (page: FramePage<T>, pageCount: number) => RenderNode[];
  foreground?: (page: FramePage<T>, pageCount: number) => RenderNode[];
  clip?: boolean;
  images?: RenderDocument['images'];
}
```
