---
type: reference
title: "Template and data contracts"
description: "Separate template declarations, run parameters and repeating records."
package_version: "1.1.0"
---

# Template and data contracts

`createReport(template, data, options)` accepts `ReportTemplate`, `DataSource` and `CreateReportOptions`. A bare `FontMap` is also accepted as argument three. Prefer `{ fontMap, resources, workingDirectory, resolveSubreportTemplate }` when combining options.

* Required template keys are `page` and `bands`. Optional `fields` and `parameters` are arrays of `{ name, type }` declarations. Types are `string`, `number`, `boolean`, `date`. Supply correctly typed values yourself. Set `defaultValue` on the parameter declaration. An omitted key uses the default. Explicit values including `null`, `false`, `0` and `""` take precedence. Child reports apply their own defaults after parameter mapping.
* Required `data.rows` is an array of objects. `data.parameters` is one object shared across the run. Neither is a JSON string. Pass images in `options.resources.images`. `data.resources` does not populate the image map.
* Use `rows: [{}]` for a single run of fixed content. `rows: []` selects the [empty-data path](../layout/bands.md). Each row runs every band in `bands.details` in order. A second detail band adds a second section per row.
* Place shared values such as a date or customer in `param` for use before the first record. Reference `field` inside details. A title is evaluated before the first row becomes current.

`DataSource` for the [table](../elements/table.md) and [subreport](../elements/subreports.md) examples. Pass this whole object as argument two to `createReport`.

```json
{
  "parameters": { "company": "North" },
  "rows": [
    { "id": "O1", "items": [{ "name": "Pen", "amount": 12 }, { "name": "Ink", "amount": 25 }] }
  ]
}
```

`param.company` is `North`, `field.id` is `O1` and `field.items` is an array. To aggregate items across orders, flatten them into the main rows or use [subreport return values](../elements/subreports.md).

## API reference

* [Page, band and data definitions](../reference/template/structure.md)
* [Build and edit reports](../reference/reports/create.md)
