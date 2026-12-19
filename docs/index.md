---
okf_version: "0.3"
title: "tsreport-core AI manual"
description: "Task guides, examples and public API contracts for tsreport-core 1.0.3."
---

# tsreport-core 1.0.3

* [Choose an entry point](reference/lookup.md) - Check the installed version and distinguish shared APIs, browser-only exports and the PDF image worker.
* [Flow layout and preflight](development/index.md) - Enable automatic pagination explicitly or check the result of either layout mode.
* [Display PDF bytes in a browser](output/preview.md) - Set up a worker, render a page or export a PNG.
* [Import or rebuild a PDF page](output/import.md) - Choose editable elements, original paints or a reconstructed drawing.

# Start from a task

* [Choose by input and required result](start/choose.md) - Pick one API and a verification step.
* [First PDF](start/program.md) - Start with a runnable invoice. Use only the public exports of tsreport-core 1.0.3.
* [Existing template](start/file.md) - Load a .report and JSON data from disk.
* [Output problems](verify/diagnosis.md) - Isolate binding, layout, resource and rendering errors.

# Tasks and features

* [Generate a report](start/index.md) - Choose an in-memory template or a .report file and export a PDF.
* [Bind data and calculate values](data/index.md) - Map rows, validate expressions, group records, and resolve totals at the correct time.
* [Design pages and bands](layout/index.md) - Size pages, place elements, paginate long text and update templates by ID.
* [Choose report elements](elements/index.md) - Select text, shapes, SVG, images, tables, crosstabs, subreports, codes, math and PDF controls.
* [Load fonts and shape text](fonts/index.md) - Match measuring and rendering fonts, set writing direction and inspect glyphs.
* [Render, combine and import documents](output/index.md) - Export PDF, preview in Canvas or SVG, combine reports and reuse existing pages.
* [Verify output and diagnose errors](verify/index.md) - Check page content, missing glyphs and failure cases before delivery.
* [Advanced workflows](advanced/index.md) - Build render nodes, process fonts and images, inspect PDF objects, or prepare interactive and print output.

# Find an exact contract in 1.0.3

* [Public API](reference/index.md) - Browse by subsystem. Open one topic and follow referenced types as needed.
* [Runtime names](reference/runtime.md) - Find an importable function, class, constant or enum.
* [Type names](reference/types.md) - Find an exported type or interface.
* [Template keys](reference/template/index.md) - Check required fields, shared properties and discriminated unions.
* [Render tree](reference/render/index.md) - Trace layout results, drawable nodes and backend methods.
