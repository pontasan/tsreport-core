---
type: recipe
title: "Paginate tables and parallel subreports"
description: "Use linked details, automatic column widths, merged cells and nested page state."
package_version: "1.0.2"
channel: development
snapshot: "2026-12-18"
---

# 1.0.2 development — Paginate tables and parallel subreports

Enable [flow](enable.md) at the root. Use ordinary [binding](../data/binding.md) and [child resolvers](../elements/subreports.md). An unresolved flow child throws. Use these settings on the template elements, keeping the original data shape.

* Place flow content in a body band. Fixed background, page header and column header cannot start flow content. Put explicit breaks in a separate band. At a shared y coordinate, give siblings disjoint x intervals. The next row follows the furthest sibling. `BandDef.keepWithNext: true` links consecutive detail bands within a record if they fit in a fresh column.
* The parent owns physical page and column transitions. Child x offsets include the subreport element and child left margin. Each level owns groups and variables. Repeated group headers must leave positive printable space. Return values reach the immediate parent. The depth limit remains ten.
* A record is charged to the page receiving its first content. If it moves before printing, recompute page and column sums there. Continuations must not increment counts again. Check restarted page numbers, horizontal columns, overlapping bottom reservations and final footers.

For one table over all main records, place this element in a once-only band, with a `default` measurer. Use rows such as `{ "name": "Pen", "amount": 5 }`.

```json
{
  "type": "table", "x": 0, "y": 0, "width": 240, "height": 0,
  "autoWidth": true,
  "columns": [{ "width": 2, "minWidth": 100 }, { "width": 1, "minWidth": 40, "maxWidth": 80 }],
  "headerRows": [{ "height": 18, "cells": [{ "text": "Item" }, { "text": "Amount" }] }],
  "detailRows": [{ "height": 18, "cells": [{ "expression": "field.name" }, { "expression": "field.amount" }] }]
}
```

* `TableElementDef.autoWidth` measures plain text and direct detail fields matching `^field\.(\w+)$`. No nested elements or computed expressions in auto-sized cells. Column `width` supplies positive allocation weights. Optional `minWidth` and `maxWidth` are pt constraints. The available total must be feasible. For fixed columns omit `autoWidth`.
* The engine repeats headers, groups row spans and keeps the final record with its footer where possible. Oversized cells split only at a common cut that preserves text runs and atomic items. An oversized header or no legal cut throws. Check extracted text for duplicates as well as page images.
* Low-level additions are optional `TableColumnDef.minWidth`, `TableColumnDef.maxWidth` and `TableLayoutContext.reuseMeasurements`. The standalone `layoutTable` still returns a single group. Automatic sizing and pagination belong to the template engine.
