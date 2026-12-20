---
type: recipe
title: "Draw without a template"
description: "Build a RenderDocument from blocks, then render to an existing or custom backend."
package_version: "1.1.0"
---

# Draw without a template

For variable-height records in mixed-width columns, [link page frames](../reference/reports/frames.md).

For rows of labels, icons or images, [arrange measured boxes](../reference/reports/stack.md) and use the resulting coordinates.

For repeated cells on facing pages see [record grids](../reference/reports/grid.md).

Use `createReport` for expressions, groups and data-driven bands. For precomputed content use [FlowBlock](../reference/reports/blocks.md) with local [RenderNode](../reference/render/tree.md) children. Use `FlowPageSettings` with separate margin keys. The template setting `page.margins` belongs to `createReport`.

```ts
import { flowLayout, buildBackgroundRect, appendBorderNodes, SvgBackend, render } from 'tsreport-core'
import type { RenderNode } from 'tsreport-core'

const children: RenderNode[] = [buildBackgroundRect(100, 40, '#EEEEEE')]
appendBorderNodes(children, 100, 40, { width: 1, color: '#111111', style: 'solid' })
const block = { height: 40, keepTogether: true, children }
const doc = flowLayout([block, block], {
  width: 120, height: 80, marginLeft: 10, marginTop: 10, marginBottom: 10,
})
const backend = new SvgBackend()
render(doc, backend)
if (backend.getPages().length !== 2) throw new Error('Expected one block per page')
```

* Blocks occupy 40 pt each with 60 pt usable. Use the optional decorator callback to return page nodes based on zero-based `pageIndex`, `totalPages` and content dimensions. No data expressions are evaluated.
* Use [renderTextToGroup](../reference/reports/text.md) with a measurer for wrapping. Build [tables or crosstabs](../reference/reports/tables.md) as groups for a known box. Preserve text runs, local coordinates, clip boundaries and transforms. Avoid modifying shared child objects across pages.
* For a custom [RenderBackend](../reference/render/backend.md) (alongside built-in `PdfBackend`, `CanvasBackend`, `SvgBackend` and [`DxfBackend`](../reference/assets/dxf.md)), implement every required method. Pair save/restore and begin/end calls. Forward images and named destinations before pages. Verify a nested, clipped group and a two-page file. [renderPage](../output/preview.md) omits document setup.
* To reuse [CanvasRenderCache](../reference/render/canvas.md) between backends, pass `renderCache` to each backend. Set a stable `page.cacheKey` and update `page.revision` whenever page content or referenced visual resources change. A group with its own `cacheKey` and `revision` uses that revision instead.
