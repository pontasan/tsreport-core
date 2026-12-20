---
type: reference
title: "Arrange measured boxes"
description: "Align mixed sizes and baselines, wrap intact groups, and measure a stack before grid pagination."
package_version: "1.1.0"
---

# Arrange measured boxes

Added in 1.1.0. Pass measured widths and heights in points to `layoutStack`. The returned `items` are positions in source order, indexed from zero. Use these positions in [render nodes](../../advanced/nodes.md).

* The default direction is `row`. Use `row-reverse` for right-to-left placement, `column` for top-to-bottom or `column-reverse` for bottom-to-top. Reverse directions keep the same record order. Sizes never stretch. Omit a frame dimension to measure its natural size.
* `gap` separates items along the main axis. With `wrap: true`, items move to the next row or column if the current run exceeds the available length. `lineGap` separates these lines. Both gaps default to zero. `keepWithNext` joins neighboring items into an indivisible run. `breakBefore` requires wrapping and starts a new line unless the line is empty. A forced break within a kept run throws.
* `marginBefore` and `marginAfter` run along the main axis in placement order. Each accepts a finite nonnegative point value (default zero) or `'auto'`. Fixed margins add to gaps and count during wrapping and measurement, including at line edges. Adjacent margins add together. Automatic margins count as zero while measuring. On each line they divide all positive remaining length equally before `justify`. They stay zero on an overflowing line. For a right-aligned price after two left-aligned labels, put `marginBefore: 'auto'` on the price and set the row width. In a reversed row the same margin goes on the right side of the price.
* `justify` distributes free space along each line. `align` aligns items across it. The item-level `align` wins. For `baseline` specify the distance from the top of each participating box to its baseline. Rows measure the maximum ascent plus the maximum descent. Baselines are unavailable in column directions. For wrapped content, `alignContent` distributes whole lines across the frame. All three settings default to `start`.
* A fixed frame too small for the result throws by default. Set `overflow: 'visible'` to obtain positions extending past its edges. Check `requiredWidth` and `requiredHeight` for the sizes before distribution. A single item larger than the frame remains intact. Clip or paginate outside this function.

For [record grids](grid.md), call with only the available width in `measureHeight`. Pass the final height and `alignContent: 'end'` to place the last row at the bottom.

```ts
import { layoutStack } from 'tsreport-core'

const result = layoutStack([
  { width: 24, height: 12, baseline: 10 },
  { width: 10, height: 9, baseline: 7 },
  { width: 17, height: 10, baseline: 8 },
], { width: 36, height: 30, gap: 2, wrap: true, align: 'baseline', alignContent: 'end' })
// Two rows, natural height 22 pt. The first two items share baseline y = 18.
```

## Runtime exports

### layoutStack

```text
function layoutStack(items: readonly StackItem[], options?: StackOptions): StackLayout;
```

## Type-only exports

### StackPacking

```text
type StackPacking = 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly';
```

### StackAlign

```text
type StackAlign = 'start' | 'center' | 'end' | 'baseline';
```

### StackItem

```text
interface StackItem {
  width: number;
  height: number;
  /** Distance from the top of a box to its text baseline. */
  baseline?: number;
  align?: StackAlign;
  /** Main-axis margins, in points or an equal share of this line's remaining space. */
  marginBefore?: number | 'auto';
  marginAfter?: number | 'auto';
  keepWithNext?: boolean;
  breakBefore?: boolean;
}
```

### StackOptions

```text
interface StackOptions {
  direction?: 'row' | 'row-reverse' | 'column' | 'column-reverse';
  width?: number;
  height?: number;
  gap?: number;
  lineGap?: number;
  wrap?: boolean;
  /** Distribution along each line. */
  justify?: StackPacking;
  /** Alignment across the line. Baseline alignment requires a row and a baseline on each participating item. */
  align?: StackAlign;
  /** Distribution of complete lines when wrapping is enabled. */
  alignContent?: StackPacking;
  overflow?: 'error' | 'visible';
}
```

### StackPlacement

```text
interface StackPlacement {
  index: number;
  line: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### StackLayout

```text
interface StackLayout {
  width: number;
  height: number;
  requiredWidth: number;
  requiredHeight: number;
  lineCount: number;
  items: StackPlacement[];
}
```
