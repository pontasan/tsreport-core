---
type: reference
title: "Version guide"
description: "Check which features and fixes are available in 1.0.2 through 1.4.0."
package_version: "1.4.0"
---

# Version guide

Run `npm ls tsreport-core` in the consumer. The [contracts](../reference/index.md) include the features and fixes below.

## Features in 1.4.0

* [Conditional layout](../layout/publication.md#conditional-layouts) supports parameters, calculations, sorting, filtering, grouped totals, alternate page and detail designs, measured heights and fixed listing positions.
* [Source bindings](../reference/reports/extraction.md) support explicit groups of text runs in one value. Use a 1.4.0 or newer reader for layouts that use these features.
* [Paragraph layout](paragraphs.md) supports line breaks between ruby pairs, polygonal float contours and footnotes that continue across pages.
* [Pattern geometry](../layout/publication.md#editing-pattern-geometry) exposes `layoutPatternFrame`, `layoutPatternLimits` and `setLayoutPatternFrame`. A pattern can be inserted before binding rows.
* [Preflight](../reference/reports/preflight.md) reports `text-overflow` for a group marked `textTruncated`, even if no line fits.
* [Text measurement](../reference/reports/text.md) selects a supported regular or bold variable font weight before shaping. An explicit `variation.wght` takes precedence.

## Features in 1.3.0

* [Editable layouts](../layout/publication.md) - Ordered sections, shared report designs, independent rows, continuation areas, placement, linked reports, snapshots, revisions and preflight.
* [Editable reports](../reference/reports/documents.md) - Read and save report documents with ordered bands. Use `createReport` with a report document or a compiled template.
* [PDF import](../output/import.md) - Positional input, explicit close, Node.js batch entry, font errors and [cell bindings](../reference/reports/extraction.md). The default [PDF parser](../reference/pdf/objects.md) validates strictly.

## Features in 1.2.0

* [Shapes](../reference/template/graphics.md) - Set `fill` or `stroke` to `null` to disable that paint. Omitted properties inherit the rectangle style and remain unset for ellipses and paths.
* [Tables](../reference/reports/tables.md) - Omit a cell background to inherit the column background, set `backcolor: null` to clear it, or use a color to override it.
* [Colors](../reference/render/color.md) - PDF, SVG, Canvas and DXF validate template color expressions. Use `transparent` as a display mode only.

## Features in 1.1.0

* [DXF drawings](../reference/assets/dxf.md) - Read, create, edit and write ASCII, binary and early DXF files (with legacy code pages), render Model and Paper Space layouts to PDF, SVG and Canvas (and `'dxf'` ImageDef vectors), convert PDF and RenderDocument analytically to DXF (`DxfBackend`, `pdfToDxf`), and handle `.sld`/`.slb` slides.
* [3D STEP models](../reference/assets/step.md) - Read, create and write ISO 10303-21 / `.stpZ` (`AP203`, `AP214`, `AP242`) models, tessellate B-Rep and NURBS geometry, project to 2D PDF/SVG/Canvas and convert bidirectionally with 3D PDF (`U3D`/`PRC`).
* [Image cropping and subregions](../elements/images.md) - Use `scaleMode: "cover"` to fill a frame proportionally and `sourceRect` to select a normalized region before scaling.
* [Tab stops](../reference/reports/text.md) - Align tab-separated fields with `left`, `center`, `right` or `decimal` stops in horizontal text and flow paragraphs.
* [Subject indexes](../reference/reports/subject-index.md) - Collect markers after pagination and group page references with `buildSubjectIndex`.
* [Table bands](../reference/reports/table-bands.md) - Plan data-dependent rectangular merges before paginating with `layoutTableBands`.
* [Comparison matrix](../reference/reports/matrix.md) - Retain multiple records per cell across row and column continuations with `layoutMatrix` and `renderMatrix`.
* [Facing pages](../reference/reports/spreads.md) - Compose columns across a spread and render each physical page fragment with `layoutSpreads` and `renderSpreads`.
* [Linked frames](../reference/reports/frames.md) - Measure and paginate atomic records through ordered rectangles with `layoutFrames` and `renderFrames`.
* [Measured boxes](../reference/reports/stack.md) - Stack or wrap variable-sized boxes before and after pagination with `layoutStack`.
* [Record grids](../reference/reports/grid.md) - Paginate repeated records across multi-track pages and masters with `inferGridMaster`, `layoutGrid` and `renderGrid`.

## Fixes in 1.0.4

* [DataSource](../data/binding.md) - Pass a typed data object directly. Omitted parameters use their template defaults.
* [Tables](../elements/table.md) - Detail expressions, callbacks and nested elements use the item row. In 1.0.3 only direct `field.key` expressions read the item reliably.
* [Subreports](../elements/subreports.md) - Malformed resolver results throw with the child reference. Return `null` for an unresolved child.
* [Layout](../layout/placement.md) - Nested visibility and overrides apply inside frames and cells. Repeated values are tracked per field. Overlapping blank strips collapse once before pagination.
* [Styles](../elements/text.md) - Conditional underline, strikethrough, vAlign and opacity apply when the condition holds.
* [Images](../elements/images.md) - `lazy` delays image resolution until the first access to drawing data.
* [ImportedCollection](../reference/pdf/import-catalog.md) - Inherits `view` from `PdfCollection`. Version 1.0.3 may report TS2430 with `exactOptionalPropertyTypes` and library checking enabled.

## PDF changes in 1.0.3

* [Browser viewer](../output/preview.md) - Import `PdfCanvasViewer` and `renderPageToPng` from `tsreport-core/browser`. The viewer takes a worker factory. Import `tsreport-core/pdf-image-worker` inside the worker module.
* [Asynchronous Canvas rendering](../reference/render/canvas.md) - Await `CanvasBackend.renderPage(page, context, options)` for a laid-out page. The existing `renderPage(page, backend)` function is synchronous.
* [PDF import](../output/import.md) - Choose `preserveTextRuns` or `preserveFormPaints` when importing editable elements. Use `PdfImporter.open(bytes).rebuildPageDrawing(index)` to reconstruct a single page drawing.
* [Image and text types](../reference/template/graphics.md) - Import `PdfCmykJpegDef` and `PdfSourceTextRunDef` with `import type`.

## Layout changes in 1.0.2

Omit `layoutMode` for default band layout. [preflight](../reference/reports/preflight.md) supports both modes.

### Runtime export

* [preflight](preflight.md) - Inspect a RenderDocument after either layout path. Returns LayoutIssue[] without changing the document.

### Type-only exports

* [ParagraphDef](paragraphs.md) - Paragraph splitting, Japanese composition, float and footnote settings.
* [PreflightOptions](preflight.md) - Font map, minimum font size and optional expected text by page.
* [LayoutIssue](preflight.md) - One finding with physical page and node path.
* [LayoutIssueCode](preflight.md) - Union of nine diagnostic codes.

### Additions to existing contracts

| Owner | Added fields | How to use |
| --- | --- | --- |
| [ReportTemplate](../reference/template/structure.md) | `layoutMode?: 'flow'`, `reflow?: { maxPasses?: number }` | [Enable flow](enable.md) on the root. Use [reflow](references.md) for page references. |
| [BandDef](../reference/template/structure.md) | `paragraph?: ParagraphDef`, `keepWithNext?: boolean` | Inherit paragraph settings or link consecutive detail bands. |
| [TextProperties](../reference/template/text.md) | `paragraph?: ParagraphDef` | The layout path consumes this on staticText and immediately evaluated textField. Form controls share the type but do not compose paragraphs. |
| [TableElementDef](../reference/template/elements.md) | `autoWidth?: boolean` | Measure [plain text columns](composition.md) in the report engine. |
| [TableColumnElementDef (nested)](../reference/template/elements.md) and [TableColumnDef](../reference/reports/tables.md) | `minWidth?: number`, `maxWidth?: number` | The template engine reads these bounds for autoWidth. Standalone layoutTable uses fixed widths. |
| [TableLayoutContext](../reference/reports/tables.md) | `reuseMeasurements?: boolean` | Reuse eligible cell measurements within layoutTable. The flow engine enables this internally. |

The standalone [flowLayout](../reference/reports/blocks.md) predates 1.0.2. Its block API does not take a ReportTemplate. Use [createReport](../reference/reports/create.md) with the root option for data-driven flow.
