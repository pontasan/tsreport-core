---
type: reference
title: "Version guide"
description: "Check which entry points and options are available when moving from 1.0.1 to 1.0.3."
package_version: "1.0.3"
---

# Version guide

Use the [current reference](../reference/index.md) for exact signatures. Match examples to the package installed by the application.

## PDF changes in 1.0.3

* [Browser viewer](../output/preview.md) - Import `PdfCanvasViewer` and `renderPageToPng` from `tsreport-core/browser`. The viewer takes a worker factory. Import `tsreport-core/pdf-image-worker` inside the worker module.
* [Asynchronous Canvas rendering](../reference/render/canvas.md) - Await `CanvasBackend.renderPage(page, context, options)` for a laid-out page. The existing `renderPage(page, backend)` function is synchronous.
* [PDF import](../output/import.md) - Choose `preserveTextRuns` or `preserveFormPaints` when importing editable elements. Use `PdfImporter.open(bytes).rebuildPageDrawing(index)` to reconstruct a single page drawing.
* [Image and text types](../reference/template/graphics.md) - Import `PdfCmykJpegDef` and `PdfSourceTextRunDef` with `import type`.

## Layout changes in 1.0.2

These features remain available in 1.0.3. Omit `layoutMode` to retain the default band layout. The [preflight API](../reference/reports/preflight.md) works with either layout mode.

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
| [TableColumnElementDef](../reference/template/elements.md) and [TableColumnDef](../reference/reports/tables.md) | `minWidth?: number`, `maxWidth?: number` | Constrain automatic widths in points. Keep width positive. |
| [TableLayoutContext](../reference/reports/tables.md) | `reuseMeasurements?: boolean` | Reuse eligible cell measurements within layoutTable. The flow engine enables this internally. |

The standalone [flowLayout](../reference/reports/blocks.md) predates 1.0.2. Its block API does not take a ReportTemplate. Use [createReport](../reference/reports/create.md) with the root option for data-driven flow.
