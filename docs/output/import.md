---
type: recipe
title: "Reuse an existing PDF page"
description: "Import editable elements and preserve page geometry, styles and asset references."
package_version: "1.0.1"
---

# Reuse an existing PDF page

Pass PDF bytes as `Uint8Array`. Use `getPdfPageCount(bytes)` for a count or `importPdfPage(bytes, 0)` for the first page. For multiple pages open once with `PdfImporter.open(bytes, { password })` and iterate from 0 to `pageCount - 1`.

```ts
import { PdfImporter, type ReportTemplate } from 'tsreport-core'

export function importSheet(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  const page = input.importPage(index, { imageIdPrefix: 'sheet' + index + '-' })
  const template: ReportTemplate = {
    page: { width: page.width, height: page.height },
    styles: page.styles,
    bands: { details: [{ height: page.height, elements: page.elements }] },
  }
  return { template, data: { rows: [{}] }, resources: { images: page.images }, fonts: page.fonts }
}
```

1. Retain the imported dimensions and zero margins. Append new fields to the returned detail band's elements for an overlay. One row renders one sheet.
2. `page.fonts` contains `ImportedFontInfo[]`. Inspect style `fontFamily` IDs and supply matching [font registrations](../fonts/setup.md). `normalizePdfEmbeddedFont(info)` returns bytes or `null`. An embedded subset may lack new characters. Use an appropriate full face for added text.
3. Pass `{ fontMap, resources }` to `createReport` and the renderer font record to `renderToPdf`. Preserve image IDs. Inspect page boxes, rotation and annotations when comparing output.
4. Use `PdfImportOptions` to select `annotationIntent` (screen or print), `includeAnnotationAppearances`, `includeInvisibleText`, `outlineText` and `fontResolver`. Outlining limits text editing. Inspect `importAnnotations(index)`, `importFormFields()` and `importOutlines()` separately. Rebuilding a template from elements alone does not preserve every document feature.

## API reference

* [Importer, pages and font resources](../reference/pdf/import.md)
