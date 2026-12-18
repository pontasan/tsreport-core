---
type: tutorial
title: "Select the development engine"
description: "Verify the installed build, enable flow on the root and render a paragraph."
package_version: "1.0.2"
channel: development
snapshot: "2026-12-18"
---

# 1.0.2 development — Select the development engine

The working tree is 1.0.2. Check the version resolved by the consuming project. The [1.0.2 additions](api.md) include one runtime function, `preflight`. Import `ParagraphDef`, `LayoutIssue`, `LayoutIssueCode` and `PreflightOptions` with `import type`. The [1.0.1 release](../index.md) lacks these exports and flow template keys.

Use a local build of the development package. Pass an embeddable Latin font buffer. This example uses one record and checks the text in drawing order.

```ts
import {
  Font, TextMeasurer, createReport, preflight, renderToPdf,
  type ReportTemplate, type ParagraphDef,
} from 'tsreport-core'

export function flowSample(buffer: ArrayBuffer) {
  const font = Font.load(buffer)
  const fontMap = new Map([['default', new TextMeasurer(font)]])
  const paragraph: ParagraphDef = { orphans: 2, widows: 2 }
  const template: ReportTemplate = {
    layoutMode: 'flow',
    page: { width: 300, height: 120, margins: { top: 10, right: 10, bottom: 10, left: 10 } },
    styles: [{ name: 'body', fontFamily: 'default', fontSize: 10 }],
    bands: { details: [{ height: 0, paragraph, elements: [
      { type: 'textField', x: 0, y: 0, width: 280, height: 0,
        style: 'body', expression: 'field.note', lineSpacing: { type: 'fixed', value: 16 } },
    ] }] },
  }
  const doc = createReport(template, { rows: [{ note: 'Order received' }] }, { fontMap })
  const issues = preflight(doc, { fontMap, minFontSize: 8, expectedText: ['Order received'] })
  if (issues.length) throw new Error(JSON.stringify(issues))
  return renderToPdf(doc, { fonts: { default: font } })
}
```

Expected result is a single PDF page. The [output APIs](../output/index.md) stay the same.

* `ReportTemplate.layoutMode?: 'flow'` on the root activates the new placement path for the tree. Omit it for traditional layout. A child's setting alone cannot opt the parent in. The released [flowLayout function](../advanced/nodes.md) independently consumes prebuilt blocks.
* `BandDef.paragraph` or an individual [text paragraph](paragraphs.md) activates paragraph composition. Plain bands can remain fixed. Tables and subreports participate in [live placement](composition.md) automatically under the opt-in.
* `ReportTemplate.reflow` enables [page references](references.md). [preflight](preflight.md) inspects an existing RenderDocument, including traditional layout, without enabling flow.
