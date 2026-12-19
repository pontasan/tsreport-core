---
type: recipe
title: "Group records and print subtotals"
description: "Use ordered groups and variable reset scopes to separate local and report totals."
package_version: "1.0.4"
---

# Group records and print subtotals

Sort the input by the group keys, outermost first. A group changes when its expression changes between adjacent records. `A, B, A` makes three groups. Add `page: { size: 'A4' }` to this root fragment. Pass the three rows below as `data.rows`.

```json
{
  "variables": [
    { "name": "subtotal", "expression": "field.amount", "calculation": "sum", "resetType": "group", "resetGroup": "dept" },
    { "name": "total", "expression": "field.amount", "calculation": "sum" }
  ],
  "groups": [{
    "name": "dept", "expression": "field.dept", "reprintHeaderOnEachPage": true,
    "header": { "height": 20, "elements": [
      { "type": "textField", "x": 0, "y": 0, "width": 160, "height": 18, "expression": "field.dept" }
    ] },
    "footer": { "height": 20, "elements": [
      { "type": "textField", "x": 0, "y": 0, "width": 160, "height": 18, "expression": "vars.subtotal" }
    ] }
  }],
  "bands": {
    "details": [{ "height": 18, "elements": [
      { "type": "textField", "x": 0, "y": 0, "width": 160, "height": 18, "expression": "field.amount" }
    ] }],
    "summary": { "height": 20, "elements": [
      { "type": "textField", "x": 0, "y": 0, "width": 160, "height": 18, "expression": "vars.total" }
    ] }
  }
}
```

For `(dept, amount)` rows `(A, 2), (A, 3), (B, 7)`, expect subtotals `5`, `7` and total `12`. Closing footers see the prior group's last row. After resets, the engine updates variables before opening headers and details. Expect drawing order `A235B7712` with no separators.

* `calculation` accepts `sum`, `average`, `min`, `max`, `count`, `distinctCount`, `first` and `nothing` (overwrite). `count` counts updates including nulls. `average` divides by the update count. Exclude invalid amounts before layout. Use `incrementCondition: "field.billable"` to limit updates. Hiding details does not filter the aggregate.
* `resetType` accepts `report` (default), `page`, `column`, `group` (set `resetGroup`) and `none`. `initialValue` is an expression. Use [deferred evaluation](timing.md) to show final values in headers.
* Control boundaries with `startNewPage`, `startNewColumn`, `minHeightToStartNewPage`, `keepTogether`, `reprintHeaderOnEachPage` and `resetPageNumber`. `footerPosition` accepts `normal`, `stackAtBottom`, `forceAtBottom` and `collateAtBottom`. Check the first and last row around each [page break](../layout/pagination.md).

## API reference

* [Page, band and data definitions](../reference/template/structure.md)
