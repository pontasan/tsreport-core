---
type: recipe
title: "Reuse an existing PDF page"
description: "Choose editable import, retained PDF text or paints, or single-page reconstruction."
package_version: "1.1.0"
---

# Reuse an existing PDF page

Start with `Uint8Array`. Use `getPdfPageCount(bytes)` for the count, `importPdfPage(bytes, 0)` for one import or `PdfImporter.open(bytes, { password })` once for repeated calls. Supply credentials at open. Indices range from 0 through `input.pageCount - 1`.

| Goal | Call on the opened importer | Result |
| --- | --- | --- |
| Edit objects or add fields | `input.importPage(index)` | ImportedPage with elements, styles and resources |
| Paint lettering as paths | `input.importPage(index, { outlineText: true })` | Glyph outlines |
| Retain encoded text | `input.importPage(index, { preserveTextRuns: true })` | Glyph preview and source runs for PDF |
| Retain native paints | `input.importPage(index, { preserveFormPaints: true })` | Editable frame with source instructions |
| Convert to CAD entities | `pdfToDxf(bytes, options)` or `dxfFromImportedPage(page)` | [DxfDocument](../reference/assets/dxf.md) with analytical curves, hatches, text, layers and images |
| Recompile the drawing | `input.rebuildPageDrawing(index)` | Single-page PDF, operation and stream counts |

`preserveFormPaints` implies `preserveTextRuns`. Either conflicts with `outlineText: true`. For display only use the [browser viewer](preview.md).

## Editable sheet

```ts
import { PdfImporter, type ReportTemplate } from 'tsreport-core'

export function importSheet(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  const page = input.importPage(index, { imageIdPrefix: 'sheet' + index + '-' })
  const group = page.pageProperties.transparencyGroup
  const template: ReportTemplate = {
    page: { width: page.width, height: page.height, ...(group && { transparencyGroup: group }) },
    styles: page.styles,
    bands: { details: [{ height: page.height, elements: page.elements }] },
  }
  return { template, data: { rows: [{}] }, resources: { images: page.images }, fontInfo: page.fonts }
}
```

* Layout with `createReport(template, data, { fontMap, resources })`. The sheet uses the imported width, height and transparency group with zero margins. The importer has applied page rotation and user units. Append overlay fields to the detail elements. Preserve image IDs.
* `fontInfo` contains `ImportedFontInfo[]`. Build the [layout and renderer maps](../fonts/setup.md) using style `fontFamily` IDs. `normalizePdfEmbeddedFont(info)` returns bytes or `null`. Use `fontResolver` for missing programs and a full face covering new text when the embedded subset is insufficient.
* `includeAnnotationAppearances` defaults to true with `annotationIntent: 'screen'`. Choose `'print'` for print visibility. Inspect `importAnnotations(index)`, `importFormFields()` and `importOutlines()` independently. Recreate the document features needed for export. Inspect `pageProperties` and `optionalContentProperties` before discarding the imported page.

## Retained content

* `preserveTextRuns` needs font outlines. Preserve encoded glyphs, positions, spacing, scale, stroke transform, tint components and source font dictionaries. Text clipping is separate. For a marked span, the first run carries the replacement in `actualText` and subsequent runs carry an empty string to prevent duplicate text on extraction. Otherwise searchability depends on the original character mappings.
* `preserveFormPaints` retains the page drawing in native coordinates, with annotation appearances separate. Each Form keeps its resources. Preserve typed arrays, `pdfPaint` and `paintScope` in memory. Retained bytes increase memory use and preclude safe [redaction](../advanced/forms.md).
* Ordinary PDF export replays unchanged groups in render order. Moving an enclosing frame moves its group. Editing children, changing geometry or replacing images can invalidate retained instructions. Unchanged nested groups may still replay. Tagged PDF, PDF/A, PDF/X, inline images, Type 3 glyph procedures and non-PDF backends use editable content for these paints.
* Eligible DeviceCMYK JPEGs retain source DCT bytes and decode parameters. Color-key masks, explicit masks and applied output profiles affect eligibility. The RGB preview may have a resampled soft mask. PDF can use the original mask stream, dimensions, decode and interpolation. `softMask.pdfSource` retains group bounds and backdrop values for blending.
* For ICC JPEG and JPEG 2000 with different mask resolution, `pdfSourceImage` retains the coded stream and color space. Replacing the preview invalidates the source binding. PDF/A and PDF/X use profile-specific image processing.

## Rebuilt drawing

```ts
import { PdfImporter } from 'tsreport-core'

export function rebuildDrawing(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  return input.rebuildPageDrawing(index)
}
```

Read `result.pdf`, `result.operations` and `result.streams`. The compiler rebuilds the drawing, Forms and tiling patterns with remapped resources and original font and image encodings. It omits annotations and document navigation. Verify one page. A pixel match tests the drawing path only. Test editable import and text extraction separately.

[Importer options](../reference/pdf/import.md) and [source image and text types](../reference/template/graphics.md).
