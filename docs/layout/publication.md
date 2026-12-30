---
type: guide
title: "Build, edit and print a publication"
description: "Choose a document, bind data, share designs, keep linked files and verify pagination."
package_version: "1.3.0"
---

# Build, edit and print a publication

Use the shared entry `tsreport-core`. Check the [installed version](../development/api.md) before generating code. Use points for geometry. Array positions and PDF input page indices start at zero. Printed page numbers in diagnostics start at one.

| Input | Read | Save | Owner of editable content |
| --- | --- | --- | --- |
| Single .report JSON string | `openReportDocument` | `saveReportDocument` | [ReportDocument](../reference/reports/documents.md) owns ordered bands and elements |
| .layout Blob | `await openPageLayout` | `savePageLayout` | [PageLayoutProject](../reference/reports/publication.md) owns definitions, reports, datasets, assets, underlays and audit entries |
| Existing workspace reports in order | `pageLayoutFromReports(files)` | `savePageLayout` | Repeated workspace/path pairs share a report ID. Each occurrence has its own section ID |
| Editable PDF extraction | [PdfImporter](../output/import.md) and [extraction](../reference/reports/extraction.md) | `pageLayoutFromComposition` then `savePageLayout` | Original artwork and record values remain separate from shared designs |

## Shared design with ten records

This example builds one 4 by 2 definition and two printed pages. The second page starts with record nine. The same detail report supplies all ten items.

```ts
import {
  bindLayoutRows, composePageLayout, emptyLayout, layoutComposition,
  layoutInspection, openPageLayout, openReportDocument,
  pageLayoutFromComposition, preflight, savePageLayout,
} from 'tsreport-core'

const detail = openReportDocument(JSON.stringify({
  name: 'item',
  pageSettings: {
    size: 'custom', width: 120, height: 60, orientation: 'landscape',
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
  },
  bands: [{
    id: 'row', type: 'detail', height: 20,
    elements: [{
      id: 'label', kind: 'textField', expression: 'field.label',
      x: 0, y: 0, width: 110, height: 18,
    }],
  }],
}))
const rows = Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1) }))
const draft = emptyLayout(480, 120, 4, 2)
draft.data.patterns.pattern1!.master.order = 'row'
const bound = await bindLayoutRows(draft, 0, rows, { design: 'blank', values: {} })
bound.templates = { pattern1: { detail } }
const project = await openPageLayout(savePageLayout(pageLayoutFromComposition(bound)))
const { document, pages } = await composePageLayout(project, 'body')
const view = layoutComposition(project)
const inspection = layoutInspection(pages, view.data.sections)
const findings = [...inspection.issues, ...preflight(document, { placements: inspection.placements })]
const counts = inspection.placements.map(items => items.length)
if (project.layout.sections.length !== 1 || counts.join(',') !== '8,2') throw new Error('Unexpected pagination')
```

This pagination example intentionally omits font files. Expect ten `unmeasured` findings. For measured output supply the same [font map](../fonts/index.md) to the composition options and preflight, and provide the corresponding font bytes to the renderer. Check findings before delivery. Text measurement and glyph coverage require the actual fonts.

## Edit a saved project

1. Resolve linked reports with `await resolveLayoutReports(parent, resolve)`. Scope every lookup to the authorized workspace and the referenced file's directory. A linked report and its input are supplied by the host. Never use an unresolved link as a blank report.
2. Use `layoutComposition(parent, resolved, fontMap)` to edit patterns. Full definition order is `parent.layout.sections`. The projection includes only pattern sections. Match by section ID when standalone reports intervene. `compositionDefinition(view, index)` provides the single design sheet.
3. Edit the shared report identified by the pattern, area and detail or heading binding. Records supply values. For a link, edit the source file or create an independent copy. Pass the edited view, original parent and resolved map to `pageLayoutFromComposition(view, parent, resolved)` to preserve links, standalone reports and underlays.
4. Use `insertLayoutPattern` in [reuse or duplicate mode](../reference/reports/grid.md). Reuse shares the grid. Duplicate gives it a separate identity. In duplicate mode, include each report ID that should become independent in `copyReports`. Other IDs retain their bindings.
5. Use `composePageLayout` to measure standalone reports, paginate and render. For linked documents pass the resolver as argument four. Preview and print the returned document. To capture a fixed edition use `freezeLayout` with the resolved reports and collected resources.

## Placement and data changes

* In [a regular grid](../reference/reports/patterns.md), `order: 'row'` proceeds right and wraps left on the next row. `'column'` proceeds down and returns to the top of the next column. A list has one column. Bind an array of objects or an object with a `rows` array. Use a blank design record for a single free sheet that must print without external data.
* For multiple regions, link the next region with `{ type: 'continue', from: sourceAreaId }`. The same list advances through that chain before a page break. Independent lists have their own positions. Explicit break, span and keep constraints can force an earlier break. A placement that cannot fit even on a fresh page is an error.
* The next pattern starts on a fresh page by default. Set `start: 'after'` and a nonnegative `gap` for placement after the occupied area when space permits. A definition count is independent of the number of printed pages.
* For [revisions](../reference/reports/revision.md), preserve stable keys and inspect conflicts. Only removals can use `vacate`. Recompose and verify page count, item order, required fields, missing images, text and bounds. For pattern consolidation, inspect excluded patterns and compare rendered pages before accepting matches.

## Persistence and host integration

The layout model has version 2. `openPageLayout` reads TSP1 through TSP4. The writer uses TSP2 or TSP4 for independent trailing edges. Preserve the Blob, including attachment bytes. For large publications stream `pageLayoutParts` in order and publish the complete file atomically. Keep temporary files, handles and caches private to each job. A JSON export of layout and datasets omits binary assets and underlays.

In the editor, **Import as underlay** creates a separate definition per chosen PDF page at its own dimensions. It does not invoke AI. Adding a guide to an existing design keeps the existing paper size. An underlay belongs to its definition, is saved with the document and stays outside printed output. To print an image, use an image element. For editable extraction use **Import with AI analysis** with an approved document and administrator-configured credentials. Keep keys outside templates, layouts, prompts and logs.

The host owns file selection, authentication, AI requests and proof discussion. The editor can publish a preview for review in a selected folder. After a correction, publish a new proof and verify the affected placement before closing the thread. Keep proof history separate from report elements and use the layout file name for publication history.
