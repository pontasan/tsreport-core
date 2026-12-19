---
type: recipe
title: "Reuse an existing PDF page"
description: "Import editable elements and preserve page geometry, styles and asset references."
package_version: "1.0.3"
---

# Reuse an existing PDF page

Pass PDF bytes as `Uint8Array`. Use `getPdfPageCount(bytes)` for a count or `importPdfPage(bytes, 0)` for the first page. For multiple pages open once with `PdfImporter.open(bytes, { password })` and iterate from 0 to `pageCount - 1`.

```ts
import { PdfImporter, type ReportTemplate } from 'tsreport-core'

export function importSheet(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  const page = input.importPage(index, { imageIdPrefix: 'sheet' + index + '-' })
  const template: ReportTemplate = {
    page: { width: page.width, height: page.height, margins: { top: 0, right: 0, bottom: 0, left: 0 } },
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

## Retain the appearance of imported pages

Use `input.importPage(index, { preserveTextRuns: true })` to keep the encoded glyph runs of filled and stroked text. The stroke uses the original user-space transform and line style. Text clipping is applied separately from glyph painting. Separation and DeviceN paints retain their original tint components on encoded runs. The preview uses glyph outlines. PDF export reuses the font dictionaries and emits text with the imported positioning, scale and spacing. Keep the source vector immutable. The original font's character mappings still determine whether the text can be searched or extracted. This option requires fonts with available outlines and cannot be combined with `outlineText: true`. Use `outlineText` when the PDF must contain only paths for the lettering.

Use `input.importPage(index, { preserveFormPaints: true })` to round-trip a page through `createReport` and `renderToPdf` with its native PDF coordinates. This enables `preserveTextRuns` and adds a page-sized frame for page content. Annotation appearances remain separate. Each painted element carries parsed instructions including the graphics state changes leading up to it. Each Form owns its own resource dictionary, including encoded images and embedded font data. Keep this metadata with the elements in memory. It increases memory use.

On ordinary PDF export, unchanged groups emit these instructions in render order with rebuilt Form references. Moving the enclosing frame still moves the group. Editing a child, deleting it, changing render geometry, or replacing its image invalidates the corresponding retained drawing. The renderer then draws the edited elements and can still use unchanged nested groups. Treat `pdfPaint` and `paintScope` as internal metadata. This feature retains source resources and is unsuitable for redaction. Tagged PDF, PDF/A, PDF/X and non-PDF backends draw from the editable representation. Inline images and Type 3 character procedures also use that representation. Matching pixels with one rasterizer does not establish equivalent text extraction or guarantee the same rendering after an edit.

For DeviceCMYK JPEGs without a color-key mask, explicit mask or applied output profile, the image element carries the source DCT bytes and PDF decoding parameters. An image soft mask keeps its own stream, dimensions, decode array and interpolation setting. The PDF renderer can sample this mask independently of the image. The resource map contains the RGB preview with any mask resampled to the preview dimensions. PDF export checks the preview digest before using the source JPEG. Replacing the preview with a different image makes the new resource authoritative. Preserve typed arrays when transferring these elements.

Imported soft masks retain their own group bounds and native backdrop components in `softMask.pdfSource`. On PDF export a mask applied to one transparency Form stays on that invocation so the backdrop participates in blending only once.

For ICC JPEG images and JPEG 2000 images whose soft mask has a different resolution, `pdfSourceImage` retains the coded stream and color space. Replacing the editable PNG invalidates the source binding. PDF/A and PDF/X export use the conformance-specific image path.

## Recompile a page drawing

`PdfImporter.open(bytes).rebuildPageDrawing(index)` returns a single-page `pdf` plus the number of parsed `operations` and `streams`. The compiler reads operands, strings, inline images and operators in order, recursively rebuilding Form XObjects and tiling patterns with remapped resources. It keeps the source fonts, images and their encodings. It omits page annotations and document navigation. This path preserves the PDF drawing model and does not measure conversion to editable report elements or Unicode extraction. Use `importPage` for that conversion.

```ts
import { PdfImporter } from 'tsreport-core'

export function rebuildDrawing(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  return input.rebuildPageDrawing(index)
}
```

## API reference

* [Importer, pages and font resources](../reference/pdf/import.md)
* [Imported image and text definitions](../reference/template/graphics.md)
