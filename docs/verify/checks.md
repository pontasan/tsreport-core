---
type: recipe
title: "Inspect rendered text and output"
description: "Traverse nested groups, assert values in drawing order and compare page counts across outputs."
package_version: "1.4.0"
---

# Inspect rendered text and output

Run before export with the [invoice](../start/program.md). Return text runs grouped by physical page, using the same replacement text rule as [preflight](../development/preflight.md).

```ts
import { checkGlyphCoverage, type Font, type RenderDocument, type RenderNode } from 'tsreport-core'

export function inspect(doc: RenderDocument, fonts: Record<string, Font>) {
  function collect(nodes: RenderNode[], text: string[]) {
    for (const node of nodes) {
      if (node.type === 'group') collect(node.children, text)
      if (node.type === 'text') {
        if (!fonts[node.fontId]) throw new Error('Unknown font: ' + node.fontId)
        text.push(node.actualText ?? node.text)
      }
    }
  }
  const pages = doc.pages.map(page => {
    const text: string[] = []
    collect(page.children, text)
    return text
  })
  const issues = checkGlyphCoverage(doc, fonts)
  if (issues.length) throw new Error(JSON.stringify(issues))
  return pages
}
```

* Compare `inspect(doc, fonts)[0]?.join('')` to `InvoiceA1,200B300Total1,500` for the fixture. Tree order is drawing order. Shaping and wrapping may split text into runs. Outlined paths, clipping, transforms and overlapping objects require a visual check.
* Check zero rows, one row, exactly full pages and one extra row. Include long text, a group crossing a boundary, a final partial column and a child spanning pages when applicable. Count stable row IDs to catch omissions or duplication. Recompute totals independently from input.
* Independently generated PDFs can differ in bytes because embedded subset font names use a random six-letter prefix. For rendering regressions compare page dimensions, text, and page images at a fixed resolution with identical fonts and renderer settings. Check links, forms, and metadata separately.
* Compare `doc.pages.length`, SVG page count and `getPdfPageCount(pdf)`. Check first and last headers, page numbers, final totals, browser images after loading and PDF form values. Use the same assets for every output.
* If a value is already wrong in `doc`, trace [input and layout](diagnosis.md) before changing a backend.

## API reference

* [Document, page and drawable nodes](../reference/render/tree.md)
* [Unicode boundaries, direction and coverage](../reference/reports/unicode.md)
