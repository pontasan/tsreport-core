---
type: reference
title: "Pages, columns and band order"
description: "Compute available space and choose the band matching the repetition frequency."
package_version: "1.4.0"
---

# Pages, columns and band order

`ReportTemplate.page` sets paper and margins. `columns` and `bands` are siblings of `page`. Use points for coordinates, margins, line widths and text sizes. Convert millimeters with `mm * 72 / 25.4`. The origin is the upper left. Positive x goes right and positive y goes down.

## Page size in points

A recognized `page.size` takes precedence over `width` and `height`. The engine uses these exact portrait dimensions in points. `orientation: "landscape"` swaps them.

| page.size | width | height |
| --- | ---: | ---: |
| A0 | 2384 | 3370 |
| A1 | 1684 | 2384 |
| A2 | 1191 | 1684 |
| A3 | 842 | 1191 |
| A4 | 595 | 842 |
| A5 | 420 | 595 |
| A6 | 298 | 420 |
| B4 | 729 | 1032 |
| B5 | 516 | 729 |
| Letter | 612 | 792 |
| Legal | 612 | 1008 |
| Tabloid | 792 | 1224 |

The default is 595 × 842 pt. For exact metric dimensions omit `size` and supply both dimensions, for example `page: { width: 210 * 72 / 25.4, height: 297 * 72 / 25.4 }`. To match [an imported PDF](../reference/pdf/import.md#importedpageboxes), pass its measured width and height directly and leave `orientation` unset.

## Margins, columns and bands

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
