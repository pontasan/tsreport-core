---
type: guide
title: "Resolve an API name and verify the build"
description: "Select a package entry, resolve a symbol and derive nested types without private imports."
package_version: "1.4.0"
---

# Resolve an API name and verify the build

Check `npm ls tsreport-core` in the consumer. The [version guide](../development/api.md) lists changes through 1.4.0. See [contracts](index.md) for signatures.

| Entry | Use |
| --- | --- |
| `tsreport-core` | Shared exports. Node selects the Node bridge under the Node condition. |
| `tsreport-core/node` | Same names with the Node bridge installed. Use for file paths and Node decoders. |
| `tsreport-core/browser` | Shared names plus `PdfCanvasViewer`, `renderPageToPng`, `prepareBrowserPdfImageResources` and types `BrowserPdfImageResources` and `BrowserPdfImagePreparationOptions`. No Node filesystem. |
| `tsreport-core/pdf-batch` | Node.js only. [importPdfFilePages and PdfBatchOptions](pdf/import.md). |
| `tsreport-core/pdf-image-worker` | Side-effect import inside a [dedicated worker](../output/preview.md). No named exports. |

1. Find the exact spelling in [values](runtime.md) or [types](types.md). For a method look up the class. From the installed package root run `rg --no-ignore '^### ReportTemplate( |$)' docs/reference` with the requested name.
2. Check the section heading. Use `import` for runtime values and `import type` for type-only exports. Referenced definitions are local to a contract. Excerpts omit module qualifiers and nonpublic members. Use `Font.load`, `PdfImporter.open` and `parsePdf` for the three classes with private constructors.
3. Follow `extends` and narrow unions by their tag. Required properties have no `?`. Type-check object literals with `satisfies`. Validate parsed JSON before layout.

### Type-only declarations

Use the [type index](types.md) to distinguish types from values. For example, `MathStyle`, `CompositeMode`, `ExtendMode`, `GlocTable`, `GlatTable`, `SillTable` and `GraphiteFeatTable` are type-only exports even where the original declaration is a class or a const enum. Do not access them as runtime properties.

## Nested types

`TableCellStyleDef` exported from the package belongs to [layoutTable](reports/tables.md). For a [template](template/elements.md) derive the type through its owner. `FontLoadOptions` in [font loading](fonts/metrics.md) is public. Its base in [container parsing](fonts/containers.md) is local. Use the [public LineSpacingDef](template/text.md) for template text.

```ts
import type { ReportTemplate, TableElementDef } from 'tsreport-core'

export type Columns = NonNullable<ReportTemplate['columns']>
export type TemplateCell = NonNullable<TableElementDef['detailRows']>[number]['cells'][number]
export type TemplateColumnStyle = NonNullable<TableElementDef['columns'][number]['style']>
```
