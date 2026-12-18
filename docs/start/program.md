---
type: tutorial
title: "Build an invoice in TypeScript"
description: "Use createReport, check glyphs and export a two-row invoice with a grand total."
package_version: "1.0.1"
---

# Build an invoice in TypeScript

Use Node.js 18+ and an ESM TypeScript project with Node types. Run `npm install --save-exact tsreport-core@1.0.1`. Put an embeddable Latin font at `body.ttf` in the working directory. Save the example as `invoice.mts` and run `npx tsc invoice.mts --module nodenext --target es2022 --strict && node invoice.mjs` with TypeScript and `@types/node` installed. Use a font covering the actual data when adapting this example.

```ts
import { readFileSync, writeFileSync } from 'node:fs'
import {
  Font, TextMeasurer, createReport, renderToPdf, checkGlyphCoverage,
  getPdfPageCount, type ReportTemplate,
} from 'tsreport-core'

const font = Font.load(Uint8Array.from(readFileSync('body.ttf')).buffer)
const fontMap = new Map([['default', new TextMeasurer(font)]])
const fonts = { default: font }
const template = {
  page: { size: 'A4', margins: { top: 36, right: 36, bottom: 36, left: 36 } },
  styles: [{ name: 'body', isDefault: true, fontFamily: 'default', fontSize: 11 }],
  variables: [{ name: 'total', calculation: 'sum', expression: 'field.amount' }],
  bands: {
    title: { height: 32, elements: [
      { type: 'textField', x: 0, y: 0, width: 300, height: 20, expression: 'param.title' },
    ] },
    details: [{ height: 22, elements: [
      { type: 'textField', x: 0, y: 0, width: 180, height: 18, expression: 'field.item' },
      { type: 'textField', x: 180, y: 0, width: 100, height: 18,
        expression: 'field.amount', pattern: '#,##0', hAlign: 'right' },
    ] }],
    summary: { height: 24, elements: [
      { type: 'staticText', x: 0, y: 0, width: 180, height: 18, text: 'Total' },
      { type: 'textField', x: 180, y: 0, width: 100, height: 18,
        expression: 'vars.total', pattern: '#,##0', hAlign: 'right' },
    ] },
  },
} satisfies ReportTemplate
const data = {
  parameters: { title: 'Invoice' },
  rows: [{ item: 'A', amount: 1200 }, { item: 'B', amount: 300 }],
}
const doc = createReport(template, data, { fontMap })
const issues = checkGlyphCoverage(doc, fonts)
if (issues.length) throw new Error(JSON.stringify(issues))
const pdf = renderToPdf(doc, { fonts })
if (getPdfPageCount(pdf) !== 1) throw new Error('Expected one page')
writeFileSync('invoice.pdf', pdf)
```

Expect one page in `invoice.pdf` with `Invoice`, `A` and `1,200`, `B` and `300`, then `Total` and `1,500`. Both calls are synchronous. `createReport` returns a `RenderDocument`. Reuse the same font IDs and font instances for rendering.

To change the input, see [data binding](../data/binding.md) or [file loading](file.md). To verify the amounts, [inspect the render tree](../verify/checks.md). For screen output, [preview the same document](../output/preview.md).

## API reference

* [Build and edit reports](../reference/reports/create.md)
* [PDF backend and output settings](../reference/render/pdf.md)
