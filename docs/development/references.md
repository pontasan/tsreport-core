---
type: recipe
title: "Resolve page references by recomposing"
description: "Insert a total or destination into flowing text and distinguish physical pages from book numbering."
package_version: "1.4.0"
---

# Resolve page references by recomposing

Set `reflow: {}` on a [flow root](enable.md). The optional `maxPasses` defaults to 12. Supply measured fonts for the paragraph style. Pass this complete `ReportTemplate` to `createReport` with `{ rows: [{}] }` and `{ fontMap }`.

```json
{
  "layoutMode": "flow", "reflow": { "maxPasses": 12 },
  "page": { "width": 240, "height": 100 },
  "styles": [{ "name": "body", "isDefault": true, "fontFamily": "default", "fontSize": 10 }],
  "bands": { "details": [
    { "height": 0, "paragraph": {}, "elements": [
      { "type": "staticText", "x": 0, "y": 0, "width": 200, "height": 0, "text": "See {{page:terms}} of {{pages}}" }
    ] },
    { "height": 0, "startNewPage": true, "paragraph": {}, "elements": [
      { "type": "staticText", "x": 0, "y": 0, "width": 200, "height": 0, "text": "Terms", "anchorName": "terms" }
    ] }
  ] }
}
```

Expect `See 2 of 2` then `Terms`. `{{pages}}` counts physical pages within this report. `{{page:terms}}` uses the physical one-based page of the named anchor. Use unique anchor names across the entire report tree. Children share the root anchor map. A missing target, oscillating page assignments or exhausting the pass limit throws. Each pass restarts layout and aggregates. Keep expressions, input and resolver results deterministic.

For a sorted list of terms with page ranges, collect markers after pagination and [build a subject index](../reference/reports/subject-index.md).

For fixed boxes use [deferred evaluation](../data/timing.md). In a continuously numbered book, `PAGE_NUMBER` includes preceding parts. `{{pages}}` remains local to each recomposed part. Test a transition from a single-digit to a two-digit destination where the inserted number can change wrapping.

## API reference

[Report options](../reference/reports/create.md) · [Subject index](../reference/reports/subject-index.md)
