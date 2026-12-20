---
type: reference
title: "Diagnose final placement with preflight"
description: "Find overlap, clipping, text, font and page issues by physical page and node path."
package_version: "1.1.0"
---

# Diagnose final placement with preflight

Import `preflight` from `tsreport-core`. See the [public signatures](../reference/reports/preflight.md). Call after layout and before export. The inspector leaves the tree unchanged.

```ts
import { preflight, type FontMap, type RenderDocument } from 'tsreport-core'

export function checkPages(doc: RenderDocument, fontMap: FontMap, expectedText: readonly string[]) {
  return preflight(doc, { fontMap, expectedText, minFontSize: 8 })
}
```

For the [invoice](../start/program.md), pass `['InvoiceA1,200B300Total1,500']` and expect `[]`. Each issue has a one-based physical `page`. A path such as `/2/0` selects `doc.pages[page - 1].children[2]` then child zero inside that group. An empty path denotes the whole page. A missing expected page can yield a page number greater than `doc.pages.length`.

* `outside-page` or `clipped` — inspect ancestor offsets, transforms and rectangular clip bounds.
* `overlap` — compare `path` and `otherPath`. Check whether stacking or punctuation placement was intentional.
* `missing-glyph` — glyph ID zero in the run or measured text. Check font ID and coverage. `unmeasured` means neither a shaped run nor a matching measurer was available.
* `small-text` — size below `minFontSize` in pt, default 0. `text-overflow` compares measured horizontal advance to node width.
* `empty-page` — no non-group node. A transparent node still counts. `content-mismatch` — different page count or concatenated text. Supply one string per physical page, in tree order with no automatic separators. Each text node contributes `actualText ?? text`.

Geometry checks cover text, images, SVG and form fields. They do not establish path intersection, full visual fidelity or PDF profile conformance. Combine with [output checks](../verify/checks.md).
