---
type: reference
title: "Diagnose final placement with preflight"
description: "Find overlap, clipping, text, font and page issues by physical page and node path."
package_version: "1.0.2"
channel: development
snapshot: "2026-12-18"
---

# 1.0.2 development — Diagnose final placement with preflight

Development build only. Check [availability](enable.md) before importing. Call after layout and before export. The inspector leaves the tree unchanged.

```text
function preflight(document: RenderDocument, options?: PreflightOptions): LayoutIssue[]
interface PreflightOptions {
  fontMap?: FontMap
  minFontSize?: number
  expectedText?: readonly string[]
}
type LayoutIssueCode = 'outside-page' | 'clipped' | 'overlap' | 'missing-glyph' | 'small-text'
  | 'text-overflow' | 'empty-page' | 'unmeasured' | 'content-mismatch'
interface LayoutIssue {
  code: LayoutIssueCode
  page: number
  path: string
  otherPath?: string
  text?: string
}
```

`page` starts at 1. A path such as `/2/0` selects `doc.pages[page - 1].children[2]` then child zero inside that group. An empty path denotes the whole page. `LayoutIssueCode` has nine values.

* `outside-page` or `clipped` — inspect ancestor offsets, transforms and rectangular clip bounds.
* `overlap` — compare `path` and `otherPath`. Check whether stacking or punctuation placement was intentional.
* `missing-glyph` — glyph ID zero in the run or measured text. Check font ID and coverage. `unmeasured` means neither a shaped run nor a matching measurer was available.
* `small-text` — size below `minFontSize` in pt, default 0. `text-overflow` compares measured horizontal advance to node width.
* `empty-page` — no painted child. `content-mismatch` — different page count or concatenated text. Supply one string per physical page, in tree order with no automatic separators. Each text node contributes `actualText ?? text`.

Geometry checks cover text, images, SVG and form fields. They do not establish path intersection, full visual fidelity or PDF profile conformance. Combine with [output checks](../verify/checks.md).
