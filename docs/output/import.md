---
type: recipe
title: "Reuse an existing PDF page"
description: "Choose editable import, retained PDF text or paints, or single-page reconstruction."
package_version: "1.4.0"
---

# Reuse an existing PDF page

Start with `Uint8Array`. Use `getPdfPageCount(bytes)` for the count, `importPdfPage(bytes, 0)` for one import or `PdfImporter.open(bytes, { password })` once for repeated calls. Supply credentials at open. Indices range from 0 through `input.pageCount - 1`.

For large files pass a `PdfByteSource` to `PdfImporter.open`. Keep the input immutable. Its `length` is the file size in bytes. Synchronous `read(offset, length)` must return exactly the requested range (at most 64 KiB per call). Each importer owns its read window and bounded object caches. Implement optional `close()` only for an owned handle. It is called once on failed open or explicit close. Release the importer in `finally`. A closed importer cannot be reused. Process and release each returned page before requesting the next. Use a dedicated worker for synchronous disk or Blob reads.

For a Node.js batch, keep the file immutable and stage pages under a job-specific key. Publish only after the promise resolves. The return value is the page count. The host supplies `path: string`, `signal: AbortSignal` and `stagePage(index: number, page: ImportedPage, pageCount: number): Promise<void>`. Import `ImportedPage` as a type from `tsreport-core`.

```ts
import { importPdfFilePages } from 'tsreport-core/pdf-batch'

const count = await importPdfFilePages(path, {
  memoryBudgetMiB: 3072,
  concurrency: 2,
  signal,
}, async (page, index, pageCount) => {
  await stagePage(index, page, pageCount)
})
```

`memoryBudgetMiB` must be a safe integer of at least 1536 or the call throws `RangeError`. The `tsreport-core/pdf-batch` runtime requires Node even when its types resolve. Keep the package external when bundling or ship `pdf-page-worker.cjs` beside the batch module.

The callback runs serially in completion order with a zero-based index. Each worker waits for its callback to finish before taking another page. Release the page after staging it. The limit is the smallest of logical CPU count, optional positive integer concurrency, page count and one worker per 1536 MiB of budget. Budget each simultaneous job separately. This estimate controls admission only. The 512 MiB old-generation limit per worker excludes image buffers and other external allocations. Select a smaller concurrency for unusually large pages.

Pass serializable import settings, including credentials, in `importOptions`. Progress, font and output-profile callbacks require the synchronous API. An abort, a worker or consumer error, or a detected file change rejects the promise. Discard staged results on failure. Deploy the package with `pdf-page-worker.cjs` beside the batch entry point.

Page import, canvas image workers, transparency analysis and merging use structural validation. The default for `parsePdf` is `validationMode: 'strict'`. Object zero must be free. Its generation does not affect page lookup. Use `parsePdf(bytes)` for strict cross-reference checks including generation 65535, or `parsePdf(bytes, { validationMode: 'structural' }).getObjectGeneration(0)` to inspect the stored generation.

| Goal | Call on the opened importer | Result |
| --- | --- | --- |
| Read the paper size only | `input.importPageBoxes(index).mediaBox` | `[0, 0, width, height]` in points including rotation and unit scale. See [page boxes](../reference/pdf/import.md#importedpageboxes). |
| Edit objects or add fields | `input.importPage(index)` | ImportedPage with elements, styles and resources |
| Paint lettering as paths | `input.importPage(index, { outlineText: true })` | Glyph outlines |
| Retain encoded text | `input.importPage(index, { preserveTextRuns: true })` | Glyph preview and source runs for PDF |
| Retain native paints | `input.importPage(index, { preserveFormPaints: true })` | Editable frame with source instructions |
| Convert to CAD entities | `pdfToDxf(bytes, options)` or `dxfFromImportedPage(page)` | [DxfDocument](../reference/assets/dxf.md) with analytical curves, hatches, text, layers and images |
| Recompile the drawing | `input.rebuildPageDrawing(index)` | Single-page PDF, operation and stream counts |

`preserveFormPaints` implies `preserveTextRuns`. Either conflicts with `outlineText: true`. For display only use the [browser viewer](preview.md).

In both validation modes, a simple font consumes one byte per character. Its ToUnicode mappings must refer to numeric codes in 0–255 within the declared ranges. Zero padding on a source does not change the code. A child mapping overrides its parent. Within a table a direct mapping takes precedence over a range. Conflicting direct mappings with distinct source widths are errors. Composite fonts retain their variable-width character codes.

Structural page import uses the following bounds for embedded resources:

- A terminal Flate image without prediction requires the final DEFLATE block. When fewer than four Adler-32 bytes remain, each must match the checksum prefix and the output must exactly fill the byte-aligned rows declared by the image. Missing bytes prevent full integrity verification. A complete checksum must always match immediately after DEFLATE.
- A PNG predictor in a terminal Flate image requires a complete checksum. A shorter final predictor row must include a valid filter and data, and the decoded byte count must exactly equal the image size. The predictor parameters describe the filter rows. The image dictionary describes the samples.
- An embedded font may repeat its last left side bearing in whole words beyond the glyph count. All declared glyph metrics must be present.

Generic stream decoding, standalone font loading and default PDF parsing keep strict validation.

## Editable sheet

```ts
import { PdfImporter, type ReportTemplate } from 'tsreport-core'

export function importSheet(bytes: Uint8Array, index: number) {
  const input = PdfImporter.open(bytes)
  try {
    const page = input.importPage(index, { imageIdPrefix: 'sheet' + index + '-' })
    const group = page.pageProperties.transparencyGroup
    const template: ReportTemplate = {
      page: { width: page.width, height: page.height, ...(group && { transparencyGroup: group }) },
      styles: page.styles,
      bands: { details: [{ height: page.height, elements: page.elements }] },
    }
    return { template, data: { rows: [{}] }, resources: { images: page.images }, fontInfo: page.fonts }
  } finally {
    input.close()
  }
}
```

* Layout with `createReport(template, data, { fontMap, resources })`. The sheet uses the imported width, height and transparency group with zero margins. The importer has applied page rotation and user units. Append overlay fields to the detail elements. Preserve image IDs.
* `fontInfo` contains `ImportedFontInfo[]`. Build the [layout and renderer maps](../fonts/setup.md) using style `fontFamily` IDs. `normalizePdfEmbeddedFont(info)` returns bytes or `null`. For non-null bytes use `Font.load(Uint8Array.from(bytes).buffer)` to pass exactly that slice. Use `fontResolver` for missing programs and a full face covering new text when the embedded subset is insufficient.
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
  try {
    return input.rebuildPageDrawing(index)
  } finally {
    input.close()
  }
}
```

Read `result.pdf`, `result.operations` and `result.streams`. The compiler rebuilds the drawing, Forms and tiling patterns with remapped resources and original font and image encodings. It omits annotations and document navigation. Verify one page. A pixel match tests the drawing path only. Test editable import and text extraction separately.

[Importer options](../reference/pdf/import.md) and [source image and text types](../reference/template/graphics.md).
