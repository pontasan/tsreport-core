---
type: troubleshooting
title: "Trace incorrect output"
description: "Locate the first failing stage from input through layout to rendering."
package_version: "1.0.3"
---

# Trace incorrect output

1. **Empty or repeated report.** Inspect [data.rows](../data/binding.md) and `bands.details`. Empty rows take `noData`. A full-dataset table inside a detail band repeats per parent. For one copy use a once-only band.
2. **Literal expression, null or stale value.** Check `text` versus `expression`, string quoting and actual parameter keys. Test [expression evaluation](../data/expressions.md) with the same row. For nested table values use [simple cell paths](../elements/table.md). Check [evaluation time](../data/timing.md) and group sort order for totals.
3. **Missing child.** Log the resolved name and working directory. Check the resolver's `{ template }` wrapper, row array, left margin and [child band selection](../elements/subreports.md).
4. **Unexpected page or overlap.** Compare usable width and remaining height with margins, header/footer reservations, spacing, band minima and stretched elements. Check [split policies](../layout/pagination.md), `positionType`, clipping, explicit breaks and a taller last footer.
5. **Missing glyph or different metrics.** Compare [font IDs](../fonts/setup.md), face indices, variation settings and actual font bytes across layout and rendering. Inspect missing code points and whether text is embedded, referenced or outlined.
6. **Missing image.** Check the [resolved image ID](../elements/images.md), bytes and decoder. Pass `doc.images` to a single-page backend. Redraw after pending Canvas images load.
7. **Correct tree, incorrect output.** Compare [SVG and Canvas](../output/preview.md) to the same [PDF](../output/pdf.md) page. Reduce to one template, minimal rows, required assets and explicit options. Preserve the original exception and failing input.
8. **Unexpected layout.** Run [preflight](../development/preflight.md) on the finished document. Use the physical page number and node path to locate the issue.
9. **Missing worker output.** Check that the [worker module](../output/preview.md) is served from the bundled URL and that the bundler kept the message handler. Await the current render before starting another one.

## API reference

* [Public contracts for tsreport-core 1.0.3](../reference/index.md)
