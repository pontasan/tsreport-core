---
type: reference
title: "API changes since 1.0.1"
description: "Find the new runtime export, four type-only exports and additions to existing definitions."
package_version: "1.0.2"
channel: development
snapshot: "2026-12-18"
---

# 1.0.2 development API changes

Start with the [1.0.1 reference](../reference/index.md). The following additions apply to all three package entry points in the 1.0.2 working build. Keep them out of code targeting 1.0.1.

## Runtime export

* [preflight](preflight.md) - Inspect a RenderDocument after either layout path. Returns LayoutIssue[] without changing the document.

## Type-only exports

* [ParagraphDef](paragraphs.md) - Paragraph splitting, Japanese composition, float and footnote settings.
* [PreflightOptions](preflight.md) - Font map, minimum font size and optional expected text by page.
* [LayoutIssue](preflight.md) - One finding with physical page and node path.
* [LayoutIssueCode](preflight.md) - Union of nine diagnostic codes.

## Additions to existing contracts

| Owner | Added fields | How to use |
| --- | --- | --- |
| [ReportTemplate](../reference/template/structure.md) | `layoutMode?: 'flow'`, `reflow?: { maxPasses?: number }` | [Enable flow](enable.md) on the root. Use [reflow](references.md) for page references. |
| [BandDef](../reference/template/structure.md) | `paragraph?: ParagraphDef`, `keepWithNext?: boolean` | Inherit paragraph settings or link consecutive detail bands. |
| [TextProperties](../reference/template/text.md) | `paragraph?: ParagraphDef` | The layout path consumes this on staticText and immediately evaluated textField. Form controls share the type but do not compose paragraphs. |
| [TableElementDef](../reference/template/elements.md) | `autoWidth?: boolean` | Measure [plain text columns](composition.md) in the report engine. |
| [TableColumnElementDef](../reference/template/elements.md) and [TableColumnDef](../reference/reports/tables.md) | `minWidth?: number`, `maxWidth?: number` | Constrain automatic widths in points. Keep width positive. |
| [TableLayoutContext](../reference/reports/tables.md) | `reuseMeasurements?: boolean` | Reuse eligible cell measurements within layoutTable. The flow engine enables this internally. |

The standalone [flowLayout](../reference/reports/blocks.md) predates 1.0.2. Its block API does not take a ReportTemplate. Use [createReport](../reference/reports/create.md) with the root option for data-driven flow.
