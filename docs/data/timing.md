---
type: recipe
title: "Evaluate page numbers and final values"
description: "Mix a current page number with the final page count in one text field."
package_version: "1.0.4"
---

# Evaluate page numbers and final values

Assign this `BandDef` to `template.bands.pageFooter`. The expression is a template literal inside a JSON string.

```json
{
  "height": 20,
  "elements": [{
    "type": "textField", "x": 0, "y": 0, "width": 100, "height": 18,
    "expression": "`${PAGE_NUMBER} / ${TOTAL_PAGES}`",
    "evaluationTime": "auto", "hAlign": "right"
  }]
}
```

* `now` is the default. `PAGE_NUMBER` and `COLUMN_NUMBER` are one-based. `REPORT_COUNT` counts records processed so far. Use `auto` for a mixed current/final label in a fixed box. For references that affect line breaks, use [flow recomposition](../development/references.md).
* `band`, `column`, `page`, `group` and `report` defer the field to the selected boundary. Set `evaluationGroup` to the group name for `group`. Use `report` for a standalone grand total in a title.
* `auto` requires a string expression. The engine analyzes references individually. Page and column numbers resolve at their respective boundaries, total pages at report end and variables according to [reset type](groups.md). `REPORT_COUNT` and `resetType: "none"` variables retain placement values. A callback with `auto` throws.
* Reserve space for the longest final value. On a three-page run verify `1 / 3`, `2 / 3`, `3 / 3`. For a separately defined `lastPageFooter`, include the field there too. Use [report books](../output/books.md) to count across templates.

## API reference

* [Styles, text and form controls](../reference/template/text.md)
