---
type: recipe
title: "Repeat table rows and merge cells"
description: "Bind nested arrays with table, format values in the correct scope and check page boundaries."
package_version: "1.0.1"
---

# Repeat table rows and merge cells

Put this `TableElementDef` in a parent detail band of height 60. With the [order input](../data/binding.md) expect one header and two item rows, `Pen 12` and `Ink 25`.

```json
{
  "type": "table", "x": 0, "y": 0, "width": 240, "height": 60,
  "dataSourceExpression": "field.items",
  "columns": [
    { "width": 160, "style": { "fontId": "default", "fontSize": 10 } },
    { "width": 80, "style": { "fontId": "default", "fontSize": 10, "hAlign": "right" } }
  ],
  "headerRows": [{ "height": 20, "cells": [{ "text": "Item" }, { "text": "Amount" }] }],
  "detailRows": [{ "height": 20, "cells": [{ "expression": "field.name" }, { "expression": "field.amount" }] }]
}
```

* Omission of `dataSourceExpression` uses all main rows. Put such a table in a once-only band to avoid repeating the entire dataset per record. An explicitly supplied expression must return an array or layout throws.
* In 1.0.1 the detail-cell shortcut reads a subrow only for an exact string matching `^field\.(\w+)$`. More complex expressions run in the parent context. For example, with parent amount 4 and child amounts 12 and 25, `field.amount + 1` prints 5 twice. Precompute `amountText` on each item and use `field.amountText` for formatted prices. Avoid callbacks in detail cell expressions because this path calls string matching. Use a [subreport](subreports.md) for child calculations.
* Match the sum of `columns[].width` to the table width. `detailRows` repeats as a set per item. Set `colSpan` or `rowSpan` on the starting cell and omit covered cells. A two-column footer can use `footerRows: [{ height: 20, cells: [{ text: 'End', colSpan: 2 }] }]`. Cell `padding` is numeric. Use `fontId`, or place child `elements` in the cell.
* The engine paginates by data rows, repeating headers and adding the footer on completion. Verify merged cells, long wrapped text and the final row near a boundary. For pivot totals use [crosstab](crosstab.md).

## API reference

* [Element union, callbacks and nested data](../reference/template/elements.md)
* [Lay out tables and crosstabs directly](../reference/reports/tables.md)
