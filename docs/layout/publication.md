---
type: guide
title: "Build, edit and print a publication"
description: "PageLayoutProject, bindLayoutRows, LayoutFlow conditions, paginateComposition, composePageLayout, .layout persistence."
package_version: "1.4.0"
---

# Build, edit and print a publication

Use the shared entry `tsreport-core`. Check the [installed version](../development/api.md) before generating code. Use points for geometry. Array positions and PDF input page indices start at zero. Printed page numbers in diagnostics start at one.

| Input | Read | Save | Owner of editable content |
| --- | --- | --- | --- |
| Editable .report JSON with a bands array | `openReportDocument` | `saveReportDocument` | [ReportDocument](../reference/reports/documents.md) owns ordered bands and elements |
| .layout Blob | `await openPageLayout` | `savePageLayout` | [PageLayoutProject](../reference/reports/publication.md) owns definitions, reports, datasets, assets, underlays and audit entries |
| Existing workspace reports in order | `pageLayoutFromReports(files)` | `savePageLayout` | Repeated workspace/path pairs share a report ID. Each occurrence has its own section ID |
| Editable PDF extraction | [PdfImporter](../output/import.md) and [extraction](../reference/reports/extraction.md) | `pageLayoutFromComposition` then `savePageLayout` | Original artwork and record values remain separate from shared designs |

For printing either .report format, `readReportTemplate(json)` accepts both the editable document and the native `ReportTemplate` with a bands object. Only open an editable document with `openReportDocument`. `insertLayoutReport` accepts a document or workspace reference. String arguments for report and data identify an existing `reportId` and `dataKey`.

## Shared design with ten records

To plan placements only, use `emptyLayout`, `bindLayoutRows` with `{ design: 'blank', values: {} }`, and `paginateComposition(bound.data)`. A blank grid can also be saved and reopened without `bound.templates`. To print field values, bind the shared detail report as shown below.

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
const rows = Array.from({ length: 10 }, (_, i) => ({
  label: String(i + 1), price: 10 + i, stock: i === 9 ? 0 : 2, featured: i === 2 ? 1 : 0,
}))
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

## Conditional layouts

Use [`LayoutFlow`](../reference/reports/revision.md#layoutflow) at `section.rules.flow` on a pattern section. Use `filter` and `sort` to select and order records. Use `pages` to choose a pattern at the start of a sheet and `details` to change the report or placement of one record. Reference existing IDs in `layout.patterns` and `layout.reports`.

Input fields for this rule are numeric `stock`, `price` and `featured` (0 or 1). The print parameter `minPrice` is a number. Use [LayoutCondition](../reference/reports/revision.md#layoutcondition) for `flow.filter` and `when`. The separate `section.rules.filter` accepts only `{ field, equals }`.

```ts
import type { LayoutFlow } from 'tsreport-core'

const menuFlow: LayoutFlow = {
  parameterTypes: { minPrice: { type: 'number', required: true } },
  parameters: { minPrice: 12 },
  filter: { expression: 'field.stock > 0 && field.price >= param.minPrice' },
  sort: [{ field: 'price' }],
  details: [{
    when: { expression: 'field.featured === 1 && columns >= 2' },
    placement: { columnSpan: 'all' },
  }],
}
```

Apply `menuFlow` to the `bound` composition from the [ten-record example](#shared-design-with-ten-records), using its imports. This example replaces the rules on a new section. Preserve unrelated rules when editing an existing section. The minimum price excludes labels 1 and 2. Label 10 is out of stock. The featured record occupies all four columns of the first row. Four more items fit below it, leaving two on the second page.

```ts
import { paginateComposition } from 'tsreport-core'

bound.data.sections[0]!.rules = { flow: menuFlow }
const saved = savePageLayout(pageLayoutFromComposition(bound))
const reopened = await openPageLayout(saved)
const plan = paginateComposition(layoutComposition(reopened).data)
const labels = plan.map(page => page.items.map(item => item.record.values.label))
console.log(labels) // [['3', '4', '5', '6', '7'], ['8', '9']]
const printed = await composePageLayout(reopened, 'body')
if (printed.pages.length !== plan.length) throw new Error('Unexpected page count')
```

To change the threshold on the reopened project, edit the pattern section and project it again. Filtering preserves the source records. For this pattern-only project an empty plan means there is nothing to print. Calling `composePageLayout` then rejects with `No pages`. The design sheet can still show source rows. Supplying an empty array to `bindLayoutRows` is invalid.

```ts
const section = reopened.layout.sections[0]
if (section?.kind !== 'pattern') throw new Error('Expected a pattern')
const parameters = section.rules!.flow!.parameters!
parameters.minPrice = 100
if (paginateComposition(layoutComposition(reopened).data).length !== 0) throw new Error('Expected no pages')
parameters.minPrice = 12
```

### Rule scope and precedence

* Conditions must return a boolean. Compare numeric flags explicitly (`field.featured === 1`). Use `field.featured` alone for a boolean field. Use a number for `param.minPrice` when comparing numeric prices.
* Calculations and filters read `field` and `param`. Page and detail rules can also read `previous`, `next`, `remaining`, `position`, `page` and `side`. Position starts at 1 and remaining includes the current record. Detail rules also have `columns`, `rows`, `area`, `availableHeight` and `freeCells`.
* Layout expressions use a scalar subset of the [expression language](../reference/reports/expressions.md). The only callable functions are `round`, `roundUp`, `roundDown`, `roundHalfEven`, `ceil`, `floor` and `trunc`. Each expression is limited to 2,048 UTF-16 code units and 256 syntax nodes.
* The default exclusive policy rejects multiple page choices or overlapping assignments to the same detail property. Inspect `LayoutConflictError.kind` and its zero-based `rules` indices. With `match: 'first'`, the first matching page rule wins. Detail rules take the first match **per property**, so a later rule can still set a different property. Use `disabled` to retain an inactive rule.

### Switching reports and measuring content

Use the same `LayoutFlow` type import. This separate configuration fragment assumes a default detail report with ID `card` and an alternate `textOnly` in `layout.reports`. Attach it to a pattern section as `rules.flow`. Provide rows with a string season, numeric rank, numeric featured flag and optional photo. Omit the `photo` key to select the text-only report. `missing` does not match `null` or `""`. See [LayoutCondition](../reference/reports/revision.md#layoutcondition) to include those values. A featured row can also span two columns.

```ts
const flow: LayoutFlow = {
  parameterTypes: { season: { type: 'string', required: true } },
  parameters: { season: 'spring' },
  filter: { expression: 'field.season === param.season' },
  sort: [{ field: 'rank' }],
  details: [
    { when: { field: 'photo', op: 'missing' }, report: 'textOnly' },
    { when: { expression: 'field.featured === 1 && columns >= 2' },
      placement: { columnSpan: 2 } }
  ],
  fitReports: [
    { report: 'card', maximum: 142 },
    { report: 'textOnly', maximum: 142 }
  ]
}
```

Register the two editable documents before attaching this flow. For a single grid supply `project`, its `patternId` and two `ReportDocument` values named `card` and `textOnly`. Import `bindLayoutReport` from `tsreport-core`.

```text
const registered = { ...project, layout: { ...project.layout, reports: { ...project.layout.reports, card, textOnly } } }
const linked = bindLayoutReport(registered, patternId, undefined, 'detail', 'card')
const target = linked.layout.sections[0]
if (target?.kind !== 'pattern' || target.patternId !== patternId) throw new Error('Expected this pattern first')
target.rules = { ...target.rules, flow }
```

Check the actual report IDs after converting a composition with `pageLayoutFromComposition(bound)`. To print the linked project above:

```text
const result = await composePageLayout(linked, 'body', { fontMap, resources: { images } }, resolve)
```

* [composePageLayout](../reference/reports/publication.md#composepagelayout) takes a string font ID in argument 2 (`'body'`) for editable fields in extracted designs. Embedded reports retain their own [font IDs](../fonts/setup.md). Argument 3 supplies measurers and a flat image map keyed by image ID. Argument 4 resolves workspace links. Omit it for embedded reports only.
* To plan placements separately, call `const resolved = await resolveLayoutReports(linked, resolve)`, then `const fitImages = await resolveLayoutFitImages(linked, resolved, load)` with an image loader. Pass this per-report map to `const view = layoutComposition(linked, resolved, fontMap, fitImages)`. After transfer use `paginateComposition(view.data, undefined, fontMap)` with the worker’s own measurers. Refresh images and fonts whenever a source changes.
* `fitReports` measures the selected detail at the actual cell width after spans. Supply point limits for height and optional reductions in tracking, line spacing and type size. An active required image must resolve. A text-only alternative can omit it. Use flowing reports for long paragraphs.
* Use `groups`, `sum`, `total`, `insert` and `pageFields` for grouped rows, aggregates, periodic inserts and page data. Use `balance` for uniform vertical detail cells without reservations. Use `multiple` for a section starting on a fresh sheet. Fix a listing with `setLayoutPositionLock` using the actual printed sheets, then recompose. Check for conflicts after changing data or page sizes.
* See [rule definitions](../reference/reports/revision.md) and [measurement and pagination signatures](../reference/reports/publication.md).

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

## Editing pattern geometry

Use `layoutPatternFrame(layout, sectionIndex, areaId)` and `setLayoutPatternFrame(project, sectionIndex, { x, y, width, height }, areaId)` with zero-based definition indices and points on the design sheet. Omit the area ID for a single grid. Use `layoutPatternLimits` to constrain the drag across all placements and both faces. Exclude neighbouring areas. Update once per gesture. Every placement uses the changed pattern and retains its own edge adjustments. Duplicate first to keep a placement independent. Changing bounds preserves gaps, track weights, data bindings and report IDs.

Use `insertLayoutPattern(project, index, { mode: 'new', master, start: 'page', gap: 0 })` to add a grid. Omit the input argument to design before binding. Supplied data must contain records. Empty sections provide design guides and contribute no printed records. Bind rows before printing.

## Persistence and host integration

The layout metadata version and the file signature are independent. `savePageLayout` writes metadata version 3 for flow rules or grouped text fields and version 2 otherwise. Use a 1.4.0 or newer reader for version 3.

| Writer | File signature | Reader |
| --- | --- | --- |
| `savePageLayout` | TSP4 for independent trailing edges, otherwise TSP2 | `openPageLayout` |
| `saveComposition` | TSP5 for flow rules or grouped text, otherwise TSP3 for independent trailing edges or TSP1 for the base format | `openComposition` or `openPageLayout` |

Use `savePageLayout` for a complete editable publication. Preserve the Blob, including attachment bytes. For large publications stream `pageLayoutParts` in order and publish the complete file atomically. Keep temporary files, handles and caches private to each job. A JSON export of layout and datasets omits binary assets and underlays.

Store guides in `PageLayoutProject.underlays`. They are saved with the project and excluded from printing. Use image elements for printable artwork. For editable input see [extraction](../reference/reports/extraction.md).

## API reference

[Page layout projects](../reference/reports/publication.md) · [Composition](../reference/reports/patterns.md) · [Rules](../reference/reports/revision.md)
