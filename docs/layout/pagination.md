---
type: recipe
title: "Break pages and columns"
description: "Choose a split policy, force a break and keep following content below growing text."
package_version: "1.0.4"
---

# Break pages and columns

Insert this `BandDef` in `bands.details[]`. Supply `rows: [{ note: 'Long text' }]` and a [font map](../fonts/setup.md). With a wrapping note the line should move below the expanded text. Test a partial page.

```json
{
  "height": 24, "splitType": "stretch",
  "elements": [
    { "type": "textField", "x": 0, "y": 0, "width": 240, "height": 18,
      "expression": "field.note", "stretchWithOverflow": true },
    { "type": "line", "x": 0, "y": 24, "width": 240, "height": 0,
      "positionType": "float", "lineWidth": 0.5 }
  ]
}
```

* `splitType: "stretch"` (default) keeps the declared height together when it fits on a fresh page or column. Growth can continue across boundaries. Use `isPrintWhenDetailOverflows: true` to repeat an element on continuation segments.
* `prevent` tries a fresh page or column first. An oversized band can still split. `immediate` allows a split at element boundaries using remaining space. For a single oversized element the engine can use stretch splitting. [Tables](../elements/table.md), crosstabs and child reports have their own row or band boundaries.
* To start each detail on a fresh page after prior content, use `startNewPage: true` on its band. To break at y=40, put `{ type: 'break', breakType: 'page', x: 0, y: 40, width: 0, height: 0 }` directly in a band. Keep breaks outside frames. `breakType: "column"` advances to the next column or page. Make breaks conditional to avoid extra pages.
* `titleNewPage: true` isolates the title and skips its page footer. `summaryNewPage: true` starts a dedicated summary page without page header or footer by default. Set `summaryWithPageHeaderAndFooter: true` to include them. The corresponding band's explicit `startNewPage` takes precedence.

For data-driven paragraphs, tables and subreports, opt into [flow layout](../development/enable.md) on the root template. See [table and subreport pagination](../development/composition.md) for column sizing and page breaks.

For prebuilt render nodes, use `flowLayout(blocks, settings, decorator?)`. Each block supplies `height`, local `children` and optional `keepTogether`. Settings use `width`, `height`, `marginTop`, `marginBottom`, `marginLeft`, `marginRight`. This standalone function returns a `RenderDocument` and takes no template or rows. For [band templates](bands.md) use `createReport`.

## API reference

* [Page, band and data definitions](../reference/template/structure.md)
* [Compose blocks, borders and barcodes](../reference/reports/blocks.md)
