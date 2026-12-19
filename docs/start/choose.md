---
type: guide
title: "Choose an API by input and required result"
description: "Select by input type, result type and whether layout must change."
package_version: "1.0.4"
---

# Choose an API by input and required result

Use the row matching the value in hand. Keep the template and data for changes to pagination or totals.

| Input | Required result | API | Check |
| --- | --- | --- | --- |
| ReportTemplate + DataSource | RenderDocument | [createReport](program.md) | Text and totals by page |
| Node .report path + DataSource | RenderDocument | [createReportFromFile](file.md) | Resource base and fileRoot |
| Measured FlowBlock[] | RenderDocument | [flowLayout](../advanced/nodes.md) | Block boundaries |
| RenderDocument | LayoutIssue[] | [preflight](../development/preflight.md) | Physical page and node path |
| RenderDocument | PDF Uint8Array | [renderToPdf](../output/pdf.md) | Reopen and count pages |
| RenderDocument | SVG string per page | [render + SvgBackend.getPages](../output/preview.md) | SVG count |
| RenderPage | Canvas after image loading | [await CanvasBackend.renderPage](../output/preview.md) | Check image pixels |
| RenderPage | One backend pass | [renderPage](../output/preview.md) | Supply resources and handle pending images |
| RenderPage | PNG Blob | [await renderPageToPng](../output/preview.md) | Pixel dimensions |
| PDF Uint8Array | Browser canvas | [await viewer.render](../output/preview.md) | One call at a time per PdfCanvasViewer |
| PDF Uint8Array | Editable ImportedPage | [PdfImporter.open + importPage](../output/import.md) | Styles, fonts and image IDs |
| PDF Uint8Array | One-page drawing | [PdfImporter.open + rebuildPageDrawing](../output/import.md) | Compare pixels separately from annotations |
| PDF Uint8Array | Objects or revisions | [parsePdf](../advanced/objects.md) | Resolve references in the owning document |
| ReportBookPart[] | Continuous numbers | [createReportBook](../output/books.md) | Boundary between parts |
| RenderDocument[] | Existing numbers | [combineReports](../output/books.md) | Image and anchor collisions |
| Uint8Array[] of PDFs | PDF bytes | [mergePdfFiles](../output/books.md) | Sum of input page counts |
| Font ArrayBuffer | Glyphs and widths | [Font.load + TextMeasurer](../fonts/measurement.md) | Coverage and truncation |

## Generate a template

1. Use `{ page, bands: { details: [{ height, elements }] } }` with `{ rows, parameters }`. Each [element](../elements/index.md) needs a `type` and `x, y, width, height` in pt. Set typography on [styles](../elements/text.md).
2. Use [groups](../data/groups.md) for adjacent keys. For child rows choose [table](../elements/table.md) for columns, [crosstab](../elements/crosstab.md) for a pivot or [subreport](../elements/subreports.md) for child variables.
3. Edit by [ID](../layout/placement.md) before layout. Use `printWhenExpression` for visibility. Set root `layoutMode: 'flow'` for [paragraph pagination](../development/enable.md).
4. Check [font IDs](../fonts/setup.md), [expressions](../data/expressions.md) and [text per page](../verify/checks.md). Use the [contract](../reference/index.md) for the installed version.
