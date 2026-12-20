---
type: recipe
title: "Pivot records by two dimensions"
description: "Use crosstab with field names, measures, subtotals and grand totals."
package_version: "1.1.0"
---

# Pivot records by two dimensions

Insert this `CrosstabElementDef` in `bands.summary.elements[]` with height 90 to aggregate the main rows once.

```json
{
  "type": "crosstab", "x": 0, "y": 0, "width": 320, "height": 90,
  "rowGroups": [{ "field": "region" }],
  "columnGroups": [{ "field": "quarter" }],
  "measures": [{ "field": "amount", "calculation": "sum", "format": "#,##0" }],
  "rowHeaderWidth": 80, "columnHeaderHeight": 20, "cellWidth": 80, "cellHeight": 20,
  "showGrandTotal": true
}
```

* Use bare property names. For rows `(region, quarter, amount)` of `(East, Q1, 2)`, `(East, Q1, 3)`, `(East, Q2, 4)`, check `5`, `4` and total `9`.
* For a nested dataset set `dataSourceExpression` to an array expression. Validate it before layout. A non-array result selects the main rows. A [table](table.md) handles invalid input differently.
* Define groups outermost first. `showSubtotals: true` adds totals for outer levels. Measures stack vertically. Calculations are `sum`, `count`, `average`, `min`, `max`. Totals re-aggregate source values. For averages verify with unequal group sizes.
* Budget one `rowHeaderWidth` per row-group level, one `cellWidth` per leaf column and extra columns for totals. Check wide pivots against [available width](../layout/bands.md).

## API reference

* [Element union, callbacks and nested data](../reference/template/elements.md)
* [Lay out tables and crosstabs directly](../reference/reports/tables.md)
