---
type: guide
title: "Choose an API by input and required result"
description: "Select by input type, result type and whether layout must change."
package_version: "1.4.0"
---

# Choose an API by input and required result

Use the row matching the value in hand. Keep the template and data for changes to pagination or totals.

| Input | Required result | API | Check |
| --- | --- | --- | --- |
| ReportTemplate or ReportDocument + DataSource | RenderDocument | [createReport](program.md) | Text and totals by page |
| Node .report path + DataSource | RenderDocument | [createReportFromFile](file.md) | Resource base and fileRoot |
| Editable .report | Edit ordered bands | [openReportDocument](../reference/reports/documents.md) | Round-trip with saveReportDocument |
| JSON rows and a shared detail design | Place records across pages | [Shared detail](../layout/publication.md#shared-design-with-ten-records) and [layout rules](../layout/publication.md#conditional-layouts) | Check the filtered sequence and page count before printing |
| Editable .layout | Edit and repaginate | [openPageLayout and composePageLayout](../layout/publication.md) | Resolve linked reports, preserve the parent and check printed pages |
| Merge consecutive table records | Variable column spans, row spans and heights | [layoutTableBands](../reference/reports/table-bands.md) | Pass indivisible bands to linked frames |
| Keyed comparison table | Multiple choices per cell, wide tables | [layoutMatrix + renderMatrix](../reference/reports/matrix.md) | Paginate both axes with shared row heights |
| Facing pages | Columns or illustrations across a spine | [layoutSpreads + renderSpreads](../reference/reports/spreads.md) | Plan two physical pages together |
| Linked frames | Intrinsic record heights and repeated headings | [layoutFrames + renderFrames](../reference/reports/frames.md) | Plan frames in reading order |
| Measured boxes | Wrapping, baseline alignment and distribution | [layoutStack](../reference/reports/stack.md) | Compute sizes before paginating |
| Records in repeated cells | Facing pages and placement metadata | [layoutGrid + renderGrid](../reference/reports/grid.md) | Reading order, spans and breaks |
| Measured FlowBlock[] | RenderDocument | [flowLayout](../advanced/nodes.md) | Block boundaries |
| RenderDocument | LayoutIssue[] | [preflight](../development/preflight.md) | Physical page and node path |
| RenderDocument | PDF Uint8Array | [renderToPdf](../output/pdf.md) | Reopen and count pages |
| RenderDocument | SVG string per page | [render + SvgBackend.getPages](../output/preview.md) | SVG count |
| RenderDocument or RenderPage | DxfDocument or DXF Uint8Array | [renderToDxf / renderToDxfBytes / DxfBackend](../reference/assets/dxf.md) | Bottom-up units (`mm`, `in`, `pt`) |
| RenderPage | Canvas after image loading | [await CanvasBackend.renderPage](../output/preview.md) | Check image pixels |
| RenderPage | One backend pass | [renderPage](../output/preview.md) | Supply resources and handle pending images |
| RenderPage | PNG Blob | [await renderPageToPng](../output/preview.md) | Pixel dimensions |
| PDF Uint8Array | Browser canvas | [await viewer.render](../output/preview.md) | One call at a time per PdfCanvasViewer |
| PDF Uint8Array | Page dimensions in points | [PdfImporter.open + importPageBoxes](../reference/pdf/import.md#importedpageboxes) | Preserve the source dimensions without applying rotation or unit scaling twice |
| Large PDF file in Node | Pages via callback | [importPdfFilePages](../output/import.md) from `tsreport-core/pdf-batch` | Set the per-job memory budget |
| Random-access PdfByteSource | Selected pages | [PdfImporter.open](../output/import.md) | Close in finally |
| Unencrypted, non-linearized PDF | Signed PDF or signature checks | [signPdf / verifyPdfSignatures](../reference/signatures/sign.md) | Check signature validity and file coverage separately |
| PDF with redaction annotations | Rebuilt PDF | [applyPdfRedactions](../reference/pdf/edit.md) | Check retained artwork and text outlines |
| PDF Uint8Array | Editable ImportedPage | [PdfImporter.open + importPage](../output/import.md) | Styles, fonts and image IDs |
| PDF Uint8Array | DxfDocument or DXF Uint8Array | [pdfToDxf / pdfToDxfBytes / pdfToDxfWithAssets](../reference/assets/dxf.md) | Entities, layers and extracted images |
| PDF Uint8Array | One-page drawing | [PdfImporter.open + rebuildPageDrawing](../output/import.md) | Compare pixels separately from annotations |
| PDF Uint8Array | Objects or revisions | [parsePdf](../advanced/objects.md) | Resolve references in the owning document |
| DXF string, Uint8Array or DxfDocument | DxfDocument or DXF Uint8Array | [readDxf / createDxf / writeDxf](../reference/assets/dxf.md) | Group order, handles and version |
| DXF string, Uint8Array or DxfDocument | PDF Uint8Array, SVG or RenderDocument | [dxfToPdf / dxfToSvg / renderDxfToDocument](../reference/assets/dxf.md) | Model or Paper Space layouts and bounds |
| STEP string, Uint8Array or StepDocument | StepDocument, RenderPage or U3D bytes | [readStep / renderStepToPage / encodeStepToU3d / stepFromPdf3DScene](../reference/assets/step.md) | B-Rep tessellation and U3D/PRC streams |
| ReportBookPart[] | Continuous numbers | [createReportBook](../output/books.md) | Boundary between parts |
| RenderDocument[] | Existing numbers | [combineReports](../output/books.md) | Image and anchor collisions |
| Uint8Array[] of PDFs | PDF bytes | [mergePdfFiles](../output/books.md) | Sum of input page counts |
| Font ArrayBuffer | Glyphs and widths | [Font.load + TextMeasurer](../fonts/measurement.md) | Coverage and truncation |

## Generate a template

1. Use `{ page, bands: { details: [{ height, elements }] } }` with `{ rows, parameters }`. Each [element](../elements/index.md) needs a `type` and `x, y, width, height` in pt. Set typography on [styles](../elements/text.md).
2. Use [groups](../data/groups.md) for adjacent keys. For child rows choose [table](../elements/table.md) for columns, [crosstab](../elements/crosstab.md) for a pivot or [subreport](../elements/subreports.md) for child variables.
3. Edit by [ID](../layout/placement.md) before layout. Use `printWhenExpression` for visibility. Set root `layoutMode: 'flow'` for [paragraph pagination](../development/enable.md).
4. Check [font IDs](../fonts/setup.md), [expressions](../data/expressions.md) and [text per page](../verify/checks.md). Use the [contract](../reference/index.md) for the installed version.
