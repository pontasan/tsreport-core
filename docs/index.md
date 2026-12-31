---
okf_version: "0.3"
title: "tsreport-core AI manual"
description: "Choose a 1.4.0 API by input, generate typed code and check the result."
---

# tsreport-core 1.4.0

* [Version scope](development/api.md) - Check the installed version before choosing a feature. `package_version` identifies the documented release. See the version guide for when a feature became available.
* [Select an API](start/choose.md) - Match the input and output. Check the [entry point](reference/lookup.md) before importing.
* [Generate a report](start/index.md) - [Invoice](start/program.md) or [Node .report file](start/file.md) to PDF.
* [Edit a .layout file](layout/publication.md) - `openPageLayout`, `bindLayoutRows`, shared `ReportDocument`, `composePageLayout`, `savePageLayout`.
* [Conditional pagination](layout/publication.md#conditional-layouts) - `LayoutFlow`, `rules.flow.filter`, `field`, `param`, `columnSpan`, `paginateComposition`, `No pages`.
* [Display PDF bytes](output/preview.md) - Browser worker, PdfCanvasViewer, Canvas, PNG and SVG.
* [Import PDF bytes](output/import.md) - Editable elements, retained paints or a rebuilt page drawing.
* [Read, render or convert CAD](reference/assets/dxf.md) - DXF <-> PDF/SVG/Canvas, Slide archives and [3D STEP](reference/assets/step.md).
* [Verify output](verify/index.md) - Check text and totals, then [diagnose failures](verify/diagnosis.md).

## Template tasks

* [Bind data](data/index.md) - Rows, parameters, expressions, group resets and deferred totals.
* [Lay out bands](layout/index.md) - Points, margins, columns, placement, breaks and edits by ID.
* [Compose flowing content](development/index.md) - layoutMode, paragraphs, tables, subreports, references and preflight.
* [Choose an element](elements/index.md) - Literal type keys and JSON insertion points.
* [Register fonts](fonts/index.md) - FontMap for layout, fonts for rendering, shaping and coverage.
* [Produce output](output/index.md) - PDF, preview, books and merging.
* [Advanced tasks](advanced/index.md) - Render nodes, fonts, codecs, PDF objects, forms, print and signatures.

## Exact names

* [Public API](reference/index.md) - Find [runtime exports](reference/runtime.md) or [type-only exports](reference/types.md). Nested definitions have no direct import.
* [Template schema](reference/template/index.md) - Check required keys, inherited fields and unions.
* [Render tree](reference/render/index.md) - Inspect layout results and backend arguments.
