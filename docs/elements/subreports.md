---
type: recipe
title: "Resolve child reports and return totals"
description: "Pass child rows and parameters to a synchronous resolver and collect values in parent variables."
package_version: "1.0.4"
---

# Resolve child reports and return totals

Call `orders(data.rows, fontMap)` with the [order data](../data/binding.md) and a [font map](../fonts/setup.md). Expect `Pen`, `Ink`, then `37`. The child computes `vars.sum` and the parent accumulates `vars.grand`.

```ts
import { createReport, type FontMap, type ReportTemplate } from 'tsreport-core'

export function orders(rows: Record<string, unknown>[], fontMap: FontMap) {
  const child: ReportTemplate = {
    page: { width: 240, height: 600 },
    variables: [{ name: 'sum', calculation: 'sum', expression: 'field.amount' }],
    bands: { details: [{ height: 20, elements: [
      { type: 'textField', x: 0, y: 0, width: 220, height: 18, expression: 'field.name' },
    ] }] },
  }
  const parent: ReportTemplate = {
    page: { size: 'A4' },
    bands: {
      details: [{ height: 20, elements: [
        { type: 'subreport', x: 0, y: 0, width: 240, height: 20,
          templateExpression: "'items'", dataSourceExpression: 'field.items',
          parameters: [{ name: 'orderId', expression: 'field.id' }],
          returnValues: [{ name: 'grand', subreportVariable: 'sum', calculation: 'sum' }] },
      ] }],
      summary: { height: 20, elements: [
        { type: 'textField', x: 0, y: 0, width: 220, height: 18, expression: 'vars.grand' },
      ] },
    },
  }
  return createReport(parent, { rows }, {
    fontMap,
    resolveSubreportTemplate(ref) {
      if (ref !== 'items') throw new Error(ref)
      return { template: child }
    },
  })
}
```

* `resolveSubreportTemplate(ref, { workingDirectory })` returns `{ template, workingDirectory? }` or `null`. A missing resolver or `null` can omit the child in default layout. [Flow placement](../development/composition.md) throws for an unresolved child. Returning a bare template, `undefined` or an invalid wrapper throws before caching. Throw for missing required children. `usingCache: true` reuses a resolved template by name within the parent run. [File loading](../start/file.md) supplies a default resolver.
* Omitted `dataSourceExpression` uses parent rows. A non-array result becomes an empty child dataset. `parametersMapExpression` supplies child parameters first, then individual `parameters` override. Read `param.orderId` in the child.
* Parent `vars.grand` receives the accumulated result. `calculation: "nothing"` copies a child value. Read it after the child runs. Report layout writes to `vars`. Standalone `evaluateExpression` reads `RETURN_VALUE` only when the caller supplies it in `ReportContext`.
* In default layout the parent places collected child bands. A nonempty child contributes title, column header, groups, details and summary. Use the parent for page headers and footers. Account for the child's left margin. `runToBottom` consumes remaining space. Nesting is limited to 10 child levels. Verify [pagination](../layout/pagination.md) with real row heights.

## API reference

* [Element union, callbacks and nested data](../reference/template/elements.md)
* [Build and edit reports](../reference/reports/create.md)
