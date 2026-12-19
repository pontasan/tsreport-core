---
type: guide
title: "Choose an API by input and required result"
description: "Identify the starting object, decide which stage must still change and select a verification step."
package_version: "1.0.3"
---

# Choose an API by input and required result

For the release, follow one row, read its guide and check only the relevant [contract](../reference/index.md). Keep the source template and data if labels, pagination or aggregates may change.

| Starting input | Required result | Call or decision | Verify |
| --- | --- | --- | --- |
| Parsed template and rows | Editable layout result | [createReport](program.md) | Inspect pages, text and totals |
| Node path and parsed data | Resolve files relative to the main template | [createReportFromFile](file.md) | Check fileRoot and child paths |
| Template element ID | Change one definition for all rows | [findElementById](../layout/placement.md) before layout | Narrow the type before mutation |
| Row-specific override | Hide a band or customize an element | [printWhenExpression or onBeforeRender](../layout/placement.md) | Check both condition branches |
| Multiple rows | Running totals or subtotals | [variables and groups](../data/groups.md) | Recalculate from sorted rows |
| Child array | Repeat formatted columns | [table](../elements/table.md) | Confirm one table per intended parent |
| Two grouping dimensions | Aggregate a matrix | [crosstab](../elements/crosstab.md) | Recompute totals from raw rows |
| Child array with independent logic | Nested groups and return values | [subreport](../elements/subreports.md) | Check the returned variable after the child |
| Template and rows | Paginate paragraphs or tables automatically | [Flow layout](../development/enable.md) | Check page breaks and repeated headers |
| RenderDocument | Check layout before delivery | [preflight](../development/preflight.md) | Inspect issue codes and physical pages |
| Measured blocks | Paginated render nodes | [flowLayout](../advanced/nodes.md) | Count page fragments |
| RenderDocument | PDF bytes | [renderToPdf](../output/pdf.md) | Reopen and compare page count |
| RenderPage | Canvas preview | [renderPage](../output/preview.md) | Pass images explicitly and redraw when ready |
| RenderDocument | One SVG per page | [render with SvgBackend](../output/preview.md) | Count SVG strings |
| Several templates | Continuous printed numbers | [createReportBook](../output/books.md) | Inspect each part boundary |
| Several documents | Preserve existing labels | [combineReports](../output/books.md) | Check image and anchor collisions |
| Several PDF byte arrays | One PDF | [mergePdfFiles](../output/books.md) | Compare total pages |
| PDF bytes | Display a page in the browser | [PdfCanvasViewer](../output/preview.md) | Await each render and release workers on close |
| RenderPage | Wait for embedded images or save a PNG | [CanvasBackend.renderPage or renderPageToPng](../output/preview.md) | Check pixel dimensions and decoded images |
| Existing PDF | Rebuild the drawing of one page | [rebuildPageDrawing](../output/import.md) | Compare appearance separately from annotations and text extraction |
| Existing PDF | Edit text, images or shapes | [PdfImporter.open](../output/import.md) | Recover assets and compare geometry |
| Existing PDF | Inspect dictionaries or append a revision | [parsePdf](../advanced/objects.md) | Inspect references and revisions |
| Font bytes | Line widths or shaped glyphs | [Font.load and TextMeasurer](../fonts/measurement.md) | Check coverage and truncation |

## Before generating code

* Use `page` and `bands` on the template, `rows` and `parameters` on the data. Empty rows select `noData`. One blank row triggers one normal pass.
* Use `fontMap` with measurers at layout time, `fonts` with Font instances at render time. Use the same IDs. Coordinates are points.
* Use `details` as an array, `elements` inside each band and `type` on each element. Check the exact [property names](../reference/template/index.md).
* Compare [rendered text](../verify/checks.md) with independently expected values before troubleshooting a backend. Preserve thrown errors.
