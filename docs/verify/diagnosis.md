---
type: troubleshooting
title: "Trace incorrect output"
description: "Locate the first failing stage from input through layout to rendering."
package_version: "1.4.0"
---

# Trace incorrect output

Find the first failing stage. Preserve the exception, minimal input, assets and options.

| Symptom | Inspect | Action |
| --- | --- | --- |
| No details or repeated report | [Rows and bands](../data/binding.md) | `rows: []` selects noData. `rows: [{}]` runs details once. Put a full-dataset table in a once-only band. |
| `No pages` with a visible design | [Filtered records](../layout/publication.md#conditional-layouts) | Inspect the print plan and `flow.parameters`. A design sheet can still display filtered source rows. |
| `Unavailable layout variable` or `Expected a boolean` | [LayoutFlow scope](../layout/publication.md#rule-scope-and-precedence) | Check the rule stage. Compare numeric flags explicitly. Use `page` only in page or detail decisions. |
| `Conflicting layout rules` or `LayoutConflictError` | [LayoutFlow](../reference/reports/revision.md#layoutflow) | Check mixed top-level and flow settings first. For conflicting matches inspect `kind` and `rules` before choosing precedence. |
| `Recompute layout measurements when replacing measured rows` | [bindLayoutRows](../reference/reports/patterns.md#bindlayoutrows) | Supply a remeasurement callback and use the returned project. |
| Literal text or `null` | [Expression](../data/expressions.md) | Check `text` vs `expression`, quoting, parameter keys and the actual row. |
| Parent value repeated in child rows | [Table cells](../elements/table.md) | Check the installed build and `dataSourceExpression`. Use the [two-row test](../elements/table.md) for computed expressions. |
| Wrong total | [Timing](../data/timing.md) | Check sort keys, group resets, increment condition and evaluation boundary. |
| Missing child | [Resolver](../elements/subreports.md) | Log the evaluated name and working directory. Return `{ template }` and supply an array of rows. |
| Extra page, overlap or clipping | [preflight](../development/preflight.md) | Locate the physical page and node path. Check available height, [splits](../layout/pagination.md), footer reservations, spacing and stretching. |
| Wrong metrics or missing text | [Fonts](../fonts/setup.md) | Match IDs, face, variation and bytes between layout and rendering. Check glyphs and outlines. |
| Missing image | [Resource resolution](../elements/images.md) | Inspect the resolved ID, bytes and decoder. Supply images for a single page and await painting. |
| Worker never responds | [Viewer](../output/preview.md) | Inspect the served worker URL and bundled handler. Serialize requests per viewer. |
| Correct tree but different output | [Inspect text](checks.md) | Compare [Canvas or SVG](../output/preview.md) and [PDF](../output/pdf.md) with identical assets. For pixel tests fix renderer, scale, DPR, size and background. |

For imported files isolate [editable import, retained paints and rebuilt drawing](../output/import.md). Compare page dimensions, image positions, clipping, masks and colors before changing output settings.
