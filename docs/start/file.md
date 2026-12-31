---
type: tutorial
title: "Load a .report file and JSON rows"
description: "Use createReportFromFile in Node.js and control which local files the engine can read."
package_version: "1.4.0"
---

# Load a .report file and JSON rows

Node only. Use the [TypeScript setup](program.md) and `body.ttf`. Save the two JSON files under the working directory. The first is a complete `ReportTemplate`, the second a `DataSource`. For either native or editable .report JSON use `readReportTemplate(json)` to obtain a printing template. `openReportDocument` is only for editable files with a bands array. JSON cannot store callbacks.

`reports/label.report`

```json
{
  "page": { "width": 180, "height": 72 },
  "bands": {
    "details": [{
      "height": 72,
      "elements": [
        { "type": "textField", "x": 8, "y": 20, "width": 164, "height": 24, "expression": "field.code" }
      ]
    }]
  }
}
```

`labels.json`

```json
{ "rows": [{ "code": "A-01" }, { "code": "B-02" }] }
```

```ts
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Font, TextMeasurer, createReportFromFile, renderToPdf } from 'tsreport-core/node'

const font = Font.load(Uint8Array.from(readFileSync('body.ttf')).buffer)
const data = JSON.parse(readFileSync('labels.json', 'utf8'))
const doc = createReportFromFile('reports/label.report', data, {
  fontMap: new Map([['default', new TextMeasurer(font)]]),
  resources: { fileRoot: resolve('reports') },
})
if (doc.pages.length !== 2) throw new Error('Expected two labels')
writeFileSync('labels.pdf', renderToPdf(doc, { fonts: { default: font } }))
```

Expect two 180 × 72 pt pages in `labels.pdf`, one code per page. Pass parsed data as argument two. Parsing JSON alone does not check the [data contract](../data/binding.md).

* By default the main path resolves from the process working directory. Relative resources then resolve from the main file's directory. The built-in child resolver uses each child's directory for its own references.
* `workingDirectory` explicitly sets the base for the main path and the main report's references. `resources.fileRoot` restricts built-in reads of templates and images. It does not set the base. Without it the engine imposes no directory limit. References outside the root, including symlinks that escape it, throw. Application reads and custom resolvers are separate.
* In a browser fetch JSON and assets first, then call `createReport` with synchronous [image](../elements/images.md) and [subreport](../elements/subreports.md) resolvers.

## API reference

* [Build and edit reports](../reference/reports/create.md)
* [Node runtime integration](../reference/reports/runtime.md)
