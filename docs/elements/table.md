---
type: recipe
title: "Repeat table rows and merge cells"
description: "Bind nested arrays with table, format values in the correct scope and check page boundaries."
package_version: "1.4.0"
---

# Repeat table rows and merge cells

Insert this `TableElementDef` in `bands.details[0].elements[]` with band height 60. With the [order input](../data/binding.md) expect one header and two item rows, `Pen 12` and `Ink 25`.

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
* `field` in `detailRows[].cells[].expression` refers to the current table row. Strings and TypeScript callbacks share this row. `vars`, `param` and the report context belong to the enclosing report. Header and footer cells use the enclosing row. Null results print empty text.
* Scope test for fixed columns. Set parent `amount` to 4 and keep child amounts 12 and 25. Replace `field.amount` above with `field.amount + 1` or `field => Number(field.amount) + 1` in TypeScript. Expect 13 and 26.
* For fixed sizing match the sum of `columns[].width` to the table width. For [flow autoWidth](../development/composition.md) supply weights instead. `detailRows` repeats as a set per item. Set `colSpan` or `rowSpan` on the starting cell and omit covered cells. A two-column footer can use `footerRows: [{ height: 20, cells: [{ text: 'End', colSpan: 2 }] }]`. Cell `padding` is numeric. Use `fontId`, or place child `elements` in the cell. Child elements take precedence over cell text and expressions. They use the same row scope as the cell.
* For pagination use the template element. Standalone `layoutTable` takes `TableDef` and returns one `RenderGroup`. Verify merged cells, long wrapped text and the final row near a boundary. For pivot totals use [crosstab](crosstab.md).

## API reference

* [Element union, callbacks and nested data](../reference/template/elements.md)
* [Lay out tables and crosstabs directly](../reference/reports/tables.md)

`autoWidth` uses `minWidth` and `maxWidth` in root `layoutMode: 'flow'` with a font map. In band mode and direct `layoutTable` calls supply the final widths. Omit a cell’s `backcolor` to inherit the column background or set it to `null` to clear it.
