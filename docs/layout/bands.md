---
type: reference
title: "Pages, columns and band order"
description: "Compute available space and choose the band matching the repetition frequency."
package_version: "1.1.0"
---

# Pages, columns and band order

`ReportTemplate.page` sets paper and margins. `columns` and `bands` are siblings of `page`. Use points for coordinates, margins, line widths and text sizes. Convert millimeters with `mm * 72 / 25.4`. The origin is the upper left. Positive x goes right and positive y goes down.

* Set `page.size` to `A0` through `A6`, `B4`, `B5`, `Letter`, `Legal` or `Tabloid`. A recognized size wins over `width` and `height`. For custom paper omit `size` and set both dimensions. Defaults are 595 × 842 pt. `orientation: "landscape"` swaps dimensions.
* Supply all four `page.margins` keys (`top`, `right`, `bottom`, `left`) or omit for zero. A4 with 36 pt margins leaves 523 × 770 pt before bands.
* Set top-level `columns: { count: 2, spacing: 15, printOrder: "vertical" }` for two 254 pt columns in that area. Default width is `(contentWidth - (count - 1) * spacing) / count`. Vertical fills down first. Horizontal fills across and advances by the tallest item in a row. Column headers, group bands, details and column footers use column coordinates.

Each `BandDef` needs `height` (minimum). Place `elements` relative to the band. Allow for `spacingBefore` and `spacingAfter`. Set `printWhenExpression` on a band to omit the entire section.

1. `background` draws behind page content. For nonempty data, `title` prints once before the initial `pageHeader` and `columnHeader`.
2. For each main record, process [group boundaries](../data/groups.md), then `details` in array order. Only `details` takes an array in `bands`. A main report with N rows and M visible detail bands processes N × M details. Group `header` and `footer` belong to `groups[]`.
3. `columnFooter` normally sits above the page footer. `floatColumnFooter: true` moves it up to the end of column content. `summary` follows the final group. `lastPageFooter` replaces `pageFooter` on the final page and can require a new page if taller.
4. With `rows: []` the main report starts a page, runs `pageHeader`, `noData` and finalization. It skips title, column headers, details and summary. For a cover with a title use `rows: [{}]`.

See [pagination](pagination.md) for title and summary exceptions and [element placement](placement.md) for dimensions.

## API reference

* [Page, band and data definitions](../reference/template/structure.md)
