---
type: reference
title: "Paginate records on a grid"
description: "Plan repeated items across rows, columns and facing pages, then render them in local coordinates."
package_version: "1.4.0"
---

# Paginate records on a grid

Added in 1.1.0 (`inferGridMaster`, `layoutGrid` and `renderGrid`). Use [flowLayout](blocks.md) for stacked variable-height blocks or [createReport](create.md) for template expressions.

1. Pass one ordered list to `layoutGrid`. Supply a page master in points. Omitted margins and gaps are zero. By default the usable width minus the gaps is divided equally among columns, and likewise for rows. Spans include intermediate gaps.
2. Check `page.items` for placement and `cell.index` for source identity. `row` and `column` start at zero at the physical top left even in RTL. Row order fills across then down. Column order fills down then across. RTL reverses horizontal progression. Defaults are row order, LTR, left binding and page 1 on the right.
3. `first` overrides the first physical page, then `left` or `right` overrides `master`. A master callback receives the displayed page number and physical side. Right binding places odd pages on the left. Reserve cells for art or fixed content with `reserved`. Draw the art in `background` or `foreground`.
4. Use `keepWithNext: 'track'` to keep a heading with its next record on the same row in row order or same column in column order. Use `'page'` to keep them on one page. Linked items move together. `breakBefore` starts a fresh track, page or requested side, adding a blank page when required. A break on a fresh track or page consumes no extra space. Empty input gives no pages. Incompatible breaks, invalid spans or a chain too large for the next empty page throw. Oversized items never split. Earlier holes are left empty.
5. Set `repeatHeader: true` on a section heading record, usually together with `keepWithNext`. On continuation pages the heading takes space before the first detail and has `repeated: true` and its original source index. Set `repeatHeader: false` on the first record outside the section, or start a new heading with `true`. For totals, exclude repeated copies. A blank facing page has no items.
6. For variable-height records, pass `measureHeight(record, width, index)`. Return a finite nonnegative minimum height in points, including any padding. The width includes spanned columns and their internal gaps. Measure with the same typography as in `content`. The grid uses the fewest whole rows that fit, including internal row gaps and respecting `rowSpan` as a minimum. For example, 63 pt needs three 30 pt rows when the gap is 2 pt. A placement attempt on a different width remeasures the record. Keep measurements deterministic and free of side effects. With a fixed grid pitch, a single item taller than a fresh page still throws.
7. Use `pagination: 'compact'` to consider page breaks between all unlinked runs. The planner first minimizes the number of physical pages including blank sides, then minimizes copies of repeated headings. It next minimizes the sum returned by `pagePenalty`, if supplied. Ties keep the most source records on the earliest page where the plans differ. This can move a whole section to a fresh page. Within a page the first available position still wins. Hard breaks, reservations, measurements and keep chains apply on every trial. Link a heading to the first one or more details with `keepWithNext` to prevent isolated headings. The default `'auto'` fills each page sequentially. Compact planning evaluates more placements, especially with a page-dependent master callback. Prefer static masters and side overrides for long books when they express the same layout.
8. For side-by-side panels whose rows share captions, return `trackLabels: panel.rows.map(row => row.caption)` from `item`. All records on a track must agree at every shared index. For example, `['S', 'M']` can share a track with `['S', 'M', 'L']`. A following `['S', 'L']` needs a new track. Comparison uses exact strings. Missing or empty arrays impose no constraints. Spans apply the same sequence to every occupied track. With column order, a track is a column. The rule only restricts placement. Supply aligned inner row sizes and draw the captions in `content`.
9. `renderGrid` invokes `content` once per placement with cell-local coordinates. Decorations use page coordinates and receive the total physical page count. Supply image bytes via `images`. Clipping defaults to false. Check [preflight](preflight.md) and [render to PDF](../../output/pdf.md). After data changes rerun both steps.

```ts
import { layoutGrid, renderGrid } from 'tsreport-core'

const items = [{ color: '#204060' }, { color: '#308850' }, { color: '#703020' }]
const pages = layoutGrid(items, {
  master: { width: 210, height: 100, rows: 2, columns: 2, columnGap: 10 },
  item: (_, i) => i === 1 ? { keepWithNext: 'track' } : {},
})
const doc = renderGrid(pages, {
  content: ({ record, width, height }) => [
    { type: 'rect', x: 0, y: 0, width, height, fill: record.color },
  ],
})
// The linked pair occupies row 1 at x = 0 and 110, y = 50.
const catalog = layoutGrid(['a', 'b', 'c', 'd', 'title', 'e', 'f'], {
  master: { width: 300, height: 200, columns: 3, rows: 2 },
  pagination: 'compact',
  item: value => value === 'title' ? { repeatHeader: true, keepWithNext: 'track' } : {},
})
// Both plans need two pages. Compact starts the title on page 2 and avoids a copy.
```

## Starting on a page side

Use `breakBefore: 'recto'` to start a chapter on an odd page number or `'verso'` for an even number. Left binding puts rectos on the right and versos on the left. Right binding reverses these physical sides. Use `'left'` or `'right'` to require a physical side in either binding. A side break on the first record can leave the starting page blank. Later breaks leave the occupied page and insert a blank if needed. Blank pages count towards pagination and receive the page decoration callbacks. Check `page.items.length` before drawing running content.

Both automatic and compact pagination honor the side. The incoming named master also applies to any inserted blank. A page penalty cannot override the break.

## Change masters with the content

Supply `namedMasters` and set `masterName` on each record using a named design. Names are nonempty, case-sensitive strings resolved against own properties. Adjacent records on the same master may share space. Changing the name, including returning to the unnamed design, starts a page and clears a running heading. A keep chain cannot cross this boundary. Missing names and conflicting keeps throw. Named designs override `first`, `left` and `right`. Use a function for a named design whose margins depend on the page side. A required blank page uses the incoming design.

```ts
import { layoutGrid, type GridMaster } from 'tsreport-core'

const list: GridMaster = { width: 400, height: 600, rows: 4, columns: 2 }
const pages = layoutGrid(['item', 'chart', 'chart', 'item'], {
  master: list,
  namedMasters: { figures: { ...list, columns: 1, rows: 2 } },
  item: value => value === 'chart' ? { masterName: 'figures' } : {},
})
// Three pages. Only pages[1].masterName is 'figures'.
```

A named master callback receives `(pageNumber, side, opening)`. Use `opening` to reserve artwork only on the first sheet of a contiguous run of that name. It is true at the start of the book or after a name change, even when returning to an earlier name. A required blank uses the incoming selection without consuming it. A forced page break within a run keeps the continuation design. Repeated headings also use the continuation design. Check `page.items.length` before painting artwork on a blank.

```ts
import { layoutGrid } from 'tsreport-core'

const body = { width: 200, height: 120, columns: 2, rows: 1 }
const sheets = layoutGrid(['intro', 'detail', 'detail', 'detail'], {
  master: body,
  item: kind => ({ masterName: kind }),
  namedMasters: {
    intro: body,
    detail: (_, side, opening) => opening
      ? { ...body, reserved: [{ row: 0, column: side === 'left' ? 0 : 1 }] }
      : body,
  },
})
// The second sheet reserves the left slot. Both slots are available on the third.
```

The same rules apply to compact pagination. A function can be evaluated for a candidate page that does not appear in the result. Keep it deterministic. Read `page.masterName` and `page.master` in the renderer or penalty function.

## Use unequal tracks

Use `columnWeights` and `rowWeights` to divide the space remaining after margins and gaps. Give one positive, finite weight per track, with a finite sum. The arrays follow physical left-to-right and top-to-bottom order even when the records flow from the right or down columns. Omit either array for equal tracks on that axis. Weights are ratios, in contrast to the gap and margin distances in points. A multi-track item includes the intervening gaps. Each candidate uses the width at that column and the smallest sufficient span from its starting row. If no such span fits, the search advances in reading order. A narrow column can be skipped even on a fresh page.

```ts
import { layoutGrid } from 'tsreport-core'

const [sheet] = layoutGrid([45], {
  master: { width: 124, height: 62, columns: 2, rows: 2,
    columnGap: 4, rowGap: 2, columnWeights: [1, 2], rowWeights: [1, 2] },
  measureHeight: (units, width) => Math.ceil(units / width) * 35,
})
// 40 pt needs 70 pt of height. The 80 pt column fits in two rows.
// sheet!.items[0] has x 44, y 0, width 80 and height 62.
```

## Span enough columns for an item

For both minimum width and measured height, a difference of up to eight times machine epsilon relative to the available span counts as a fit. Returned box dimensions retain their calculated precision.

Use `columnSpan: 'all'` for a full-width heading, `rowSpan: 'all'` for a full-height sidebar, or both for a full sheet. Spans resolve against the selected master on each placement attempt, including repeated headings on a different master. They cover the entire physical axis inside the margins, including internal gaps. A partially occupied row cannot take a full-width item. Reserved cells still block placement. The scan advances without rearranging earlier records. Minimum width and measured height still apply. Returned spans are positive integers.

Return `minWidth` in points from `item`. Include padding and borders. The value must be finite and nonnegative. At each possible leading edge, the planner uses the fewest complete columns whose combined width, including internal gaps, reaches that minimum and respects `columnSpan`. It then calls `measureHeight` with that width. It does not widen a box just to reduce wrapping. An occupied span, reservation or insufficient remaining width advances the search. A kept group that cannot fit an empty page throws.

```ts
import { layoutGrid } from 'tsreport-core'

const pages = layoutGrid([1, 2, 3], {
  master: { width: 280, height: 160, columns: 3, rows: 2, columnGap: 5 },
  item: variants => ({ minWidth: variants * 90 }),
})
// Widths are 90, 185 and 280. The last record starts the second row.
```

## Score alternative breaks

`pagePenalty(page, isLast)` requires `pagination: 'compact'`. Return a finite nonnegative number, keeping the accumulated sum finite. The planner scores nonempty candidate pages, including tentative placements and repeated headings. It skips blank sides. `isLast` is true when the candidate consumes the remaining input. Read the physical side, number, master and placements without mutating them. The items array is a snapshot. Its entries, records and master are shared. Keep the callback deterministic and free of side effects. The planner may discard candidates without scoring them. Scoring incurs an array copy per evaluated candidate.

For example, penalize the square of unused capacity on uniform pages. Seven single-cell items on two six-cell pages then split four and three. The default tie break would put six on the first page. If items span cells or the master reserves space, count occupied and reserved cells explicitly.

```ts
import { layoutGrid } from 'tsreport-core'

const pages = layoutGrid([1, 2, 3, 4, 5, 6, 7], {
  master: { width: 300, height: 200, columns: 3, rows: 2 },
  pagination: 'compact',
  pagePenalty: page => (page.master.columns * page.master.rows - page.items.length) ** 2,
})
```

## Derive a master from horizontal rules

Call `inferGridMaster` on the horizontal strokes of one complete blank grid converted to top-left page coordinates in points. Supply both outer boundaries and every row division. For each boundary give one continuous line per column or its component segments. Omit decorations and other tables. Each visible gutter must exceed the tolerance. A line across the entire width defines one column even when vertical strokes cross it.

```ts
import { inferGridMaster, layoutGrid, type GridRule } from 'tsreport-core'

const rules: GridRule[] = [10, 42, 74].flatMap(y => [
  { x: 10, y, width: 60 }, { x: 80, y, width: 60 }
])
const master = inferGridMaster(rules, { width: 150, height: 84 }, 0.01)
const pages = layoutGrid(['A', 'B', 'C', 'D', 'E'], { master })
// Two rows and two columns. E starts a second page.
```

The finite nonnegative tolerance is in points. Each level includes segments within that distance of its first y. Overlapping or touching segments and gaps up to that distance merge. Each column's left and right edges must each agree across all levels within tolerance. The estimate uses the midpoint of the observed extremes. Gutters must fit one common mean gap within tolerance, including cumulative drift. Row and column sizes use equal tracks when the cumulative differences from equal sizes fit within tolerance. Otherwise the measured sizes become weights. The result has no row gap. Set `order`, `direction` and reservations separately.

Invalid dimensions, off-page or nonpositive segments, fewer than two levels and inconsistent columns or gutters throw `RangeError`. An entirely absent row boundary is indistinguishable from a taller row. Check the returned counts against any known constraints. The function takes geometry only. It does not extract strokes, identify records or decide the reading order.

## Runtime exports

### inferGridMaster

```text
function inferGridMaster(rules: readonly GridRule[], page: { width: number; height: number; }, tolerance: number): GridMaster;
```

### layoutGrid

```text
function layoutGrid<T>(records: readonly T[], options: GridOptions<T>): GridPage<T>[];
```

### renderGrid

```text
function renderGrid<T>(pages: readonly GridPage<T>[], renderer: GridRenderer<T>): RenderDocument;
```

## Type-only exports

### GridRule

```text
interface GridRule {
  x: number;
  y: number;
  width: number;
}
```

### GridArea

```text
interface GridArea {
  /** Physical, zero-based coordinates from the top left. */
  row: number;
  column: number;
  rowSpan?: number;
  columnSpan?: number;
}
```

### GridMaster

```text
interface GridMaster {
  width: number;
  height: number;
  margins?: Partial<Margins>;
  rows: number;
  columns: number;
  rowWeights?: readonly number[];
  columnWeights?: readonly number[];
  rowGap?: number;
  columnGap?: number;
  /** A track is a row in row order and a column in column order. */
  order?: 'row' | 'column';
  direction?: 'ltr' | 'rtl';
  reserved?: readonly GridArea[];
}
```

### GridItem

```text
interface GridItem {
  /** Requested content height in points when rowSizing is content. */
  height?: number;
  /** Minimum spanned width in points, including padding. Never reduces columnSpan. */
  minWidth?: number;
  /** Use the named master on every page carrying this record. */
  masterName?: string;
  /** 'all' occupies every physical row of the selected master. */
  rowSpan?: number | 'all';
  /** 'all' occupies every physical column of the selected master. */
  columnSpan?: number | 'all';
  /** Recto starts on an odd folio, verso on an even folio, for either binding. */
  breakBefore?: 'track' | 'page' | 'left' | 'right' | 'recto' | 'verso';
  keepWithNext?: 'track' | 'page';
  /** Ordered labels shared by each occupied track. Common positions must match. */
  trackLabels?: readonly string[];
  /** True starts a repeated heading. False ends repetition before this record. */
  repeatHeader?: boolean;
}
```

### GridOptions

```text
interface GridOptions<T> {
  rowSizing?: 'fixed' | 'content';
  /** Compact mode minimizes page count, then repeated headings, then penalties, then favors fuller earlier pages. */
  pagination?: 'auto' | 'compact';
  /** Compact mode sums nonnegative penalties for nonempty candidate pages after comparing heading copies. */
  pagePenalty?: (page: GridPage<T>, isLast: boolean) => number;
  master: GridMaster | ((pageNumber: number, side: 'left' | 'right') => GridMaster);
  /** A name change starts an opening page. A required blank does not consume the opening. */
  namedMasters?: Readonly<Record<string, GridMaster | ((pageNumber: number, side: 'left' | 'right', opening: boolean) => GridMaster)>>;
  first?: GridMaster;
  left?: GridMaster;
  right?: GridMaster;
  startPageNumber?: number;
  binding?: 'left' | 'right';
  item?: (record: T, index: number) => GridItem;
  /** Minimum height in points at the spanned width. Recomputed when the width changes. */
  measureHeight?: (record: T, width: number, index: number) => number;
}
```

### GridPlacement

```text
interface GridPlacement<T> {
  record: T;
  index: number;
  /** True only on a continuation copy. The source index stays unchanged. */
  repeated?: true;
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### GridPage

```text
interface GridPage<T> {
  number: number;
  side: 'left' | 'right';
  master: GridMaster;
  masterName?: string;
  items: GridPlacement<T>[];
}
```

### GridRenderer

```text
interface GridRenderer<T> {
  /** Return nodes in cell-local coordinates. */
  content: (placement: GridPlacement<T>, page: GridPage<T>) => RenderNode[];
  background?: (page: GridPage<T>, pageCount: number) => RenderNode[];
  foreground?: (page: GridPage<T>, pageCount: number) => RenderNode[];
  clip?: boolean;
  images?: RenderDocument['images'];
}
```

## Editable page composition

Use `PdfImporter.importPage(index, { compositionText: true, imageIdPrefix })` with a unique image prefix per source page.
`compositionMarks(page)` returns text and image centres in points from the upper left. An embedded outline with known
text retains the vector and exposes `compositionText`. Unmapped source characters require review.

`extractCompositionPage(page, analysis, prefix)` partitions the element tree by a physical row-major slot string
(`P` content, `H` heading, `.` empty). The region origin and cell pitches are in points. Named field centres are
fractions of one cell. Use a unique prefix. Keep the returned designs and images separately from editable records.
`inferPageSection(observations, name, firstPageNumber)` fits a matching grid and heading policy to consecutive
observations. Split sections on paper size or layout changes. Page sizes come from the imported page.

`paginateComposition(book)` recalculates positions after edits. `composePages(book, fontId, options, insertions)`
uses the same layout engine as a band report. Each insertion has a zero-based index of the grid page before which
to insert its ReportBookPart. Pass the page count to append. Supply the editing font in the font map.
Use `compositionPart` for one calculated sheet. Page furniture is indexed by sheet within the section.

Use `reconcilePageAnalyses` on consecutive proposals and mark coordinates before extraction.
It tests photo cells against text-only headings, restores observed grid capacity across related pages,
and locates the gap between rows. It does not synthesize missing images or text.
Heading fields use text and image keys independent of product field labels.
The spacing policies `facing` and `facing-left` penalize unused trailing cells on right and left
continuation pages respectively, so a fragment can start on either side of a spread.

### Editing repeated content

Set `PagePattern.content.detail` or `PagePattern.content.heading` to a report template for the corresponding
cells. Each instance receives one row containing that record's `values`. Use expressions such as
`field.label` for text, barcodes and image sources. The child content is placed above the extracted design.
Supply the book with its patterns when calling `compositionPart` for a sheet from `paginateComposition`.
Each cell reserves its own box. A subreport with `fixedBox: true` clips to the element bounds,
keeps the child left margin inside the box, and rejects page breaks and excess band height.
Use zero margins and a detail band the size of the cell to design edge-to-edge content.

For editable PDF extraction with native PDF text output, request `compositionText: true`.
Non-embedded text stays editable. Keep embedded font dictionaries and typed arrays intact.
Unchanged runs retain their original encoded text, fonts and glyph outlines. A changed field is
typeset with the supplied editing font. Provide a unique image prefix per source page.

Use `measureRuledTable(page, proposal)` to measure row boundaries from horizontal rules
within a proposed table. It returns a page analysis when the evidence supports a table.
For unequal heights, `rowEdges` stores the absolute top of each row and the bottom of the last row.
For repeated full-width headings followed by divided detail rows, `columnEdges` stores
the absolute left edges and the final right edge. The first edge equals `left` and
the total width equals `columns * pitchX`. The measured edges determine occupancy and
the grid weights. They cannot be combined with per-row card counts (`rowColumns`).
A full-width rule moves with its heading. Interior dividers remain page furniture.
Keep these coordinates with the analysis during extraction. Use `matchPageSection` to check
whether consecutive observations share a pagination rule. It returns `undefined` if no rule fits.

Continuation headings share the source record. `repeatDesigns` on that heading maps
zero-based section page indices to local artwork. When loading individual pages, include
the item's `repeatDesign` if present. A field edit still affects every occurrence.

## Editable publications

The following fragments use named imports from `tsreport-core`. Supply the input `file: Blob`, a zero-based printed page `index`, the registered `fontId: string` and `options: CreateReportOptions` for single-page output. Use nonempty arrays of objects for `rows`, `products`, `accessories`, `otherRows` and `lastRows`. See [runnable setup and pagination](../../layout/publication.md#shared-design-with-ten-records).

`openComposition(blob)` reads TSP1, TSP3 and TSP5 and retains independent compressed page blobs. `saveComposition(project)` selects the [composition signature](../../layout/publication.md#persistence-and-host-integration) from the features used. For a full .layout project use `openPageLayout` and `savePageLayout`. A pattern's `detail` and `heading` sources in `project.templates` are [editable report documents](documents.md). The caller owns the optional metadata in each audit entry.

```ts
const project = await openComposition(file)
const pages = paginateComposition(project.data)
const sheet = pages[index]
if (!sheet) throw new RangeError('No printed page at this index')
const pageBook = await materializeComposition(project, project.data, sheet)
const single = createReportBook([compositionPart(sheet, pageBook, fontId, options)])
```

Use a zero-based page index for selective resource loading. Recalculate pages after edits. `bindLayoutRows(project, sectionIndex, rows, prototype)` replaces ungrouped rows. Pass a record array or `{ rows }`. A section containing heading records cannot be rebound with this API. To regenerate groups from flat records, use `LayoutFlow.groups` on the source section. Unbound placement guides are never saved as data.

`await composeProject(project, fontId, options, resolve)` creates the whole render document and loads all page resources. When a report is inserted, the caller must resolve its workspace and path to a `ReportBookInput` containing either a native template or an editable document. The `before` position is one-based. Pass the resulting document to `renderToPdf` with the required fonts.

### Multiple areas on one sheet

Define `PagePattern.areas` in points. Each area has its own grid, position, ID and source. Areas must fit the page without overlapping. One main area starts the section list. A continuation consumes the next available record. After the last area, the next sheet starts with the first area. Explicit page breaks skip all remaining areas on the current sheet.

```ts
const layout = setCompositionAreas(emptyLayout(600, 800, 4, 2), 'pattern1', [
  { id: 'A', x: 20, y: 20, width: 560, height: 360, rows: 1, columns: 4, source: { type: 'main' } },
  { id: 'B', x: 20, y: 400, width: 560, height: 380, rows: 1, columns: 3, source: { type: 'continue', from: 'A' } },
])
const bound = await bindLayoutRows(layout, 0, rows, { design: 'blank', values: {} }, 'B')
const sheets = paginateComposition(bound.data)
```

- `independent` uses `section.areaRecords[id]`. Binding to a continuation replaces the input of its source list.
- `same` with `from` reuses the values of the source list across all connected areas on the same sheet. Its own areas must have sufficient capacity.
- `children` with `from` and `field` reads an array of records from each parent detail, in order. Headings do not produce children. Overflow continues onto subsequent pages.
- Each list has at most one continuation per area. Cycles, unknown references and orphaned datasets are invalid.

Store one editable definition per pattern, area and band kind in `project.templates[patternId].areas[areaId].detail` or `.heading`. For a single grid without explicit areas, use `project.templates[patternId].detail` or `.heading`. The page number and record index never identify a template. Editing any placement updates every use across the document. Each record carries its own values. Imported source graphics remain in page assets. `replaced` lists source fields superseded or removed by the shared edit for each kind.

Use `regroupCompositionPage` only on an unedited single source sheet with detail records and no existing area templates. It assigns original artwork to all occupied cells of the new grids by its location and keeps page decorations outside these cells. Every declared cell must contain content. The source project remains unchanged.

### Starting the next pattern

A section starts on a new page by default. Set `start: 'after'` and a nonnegative `gap` in points to start below the deepest occupied cell of the preceding section. The bottom margin, row heights, reserved cells and heading links constrain the remaining capacity. The following section starts on a fresh sheet when the paper dimensions differ or that section supplies its own page furniture. Explicit page breaks still apply. Use `start: 'page'` for a forced page boundary.

```ts
const items = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, products, { design: 'blank', values: {} })
const combined = await insertCompositionSection(items, 0, {
  start: 'after', gap: 8, columns: 3, rows: 3,
}, accessories)
const pages = paginateComposition(combined.data)
```

With ten products and nine accessories, page two contains two products and the first three accessories. Each placement uses `item.pattern ?? page.pattern` to find its template. On a shared sheet `item.sectionIndex` identifies the section of an appended placement. Recalculate after changes to either dataset.

### Design sheets and printed pages

Use `project.data.sections.length` for the design count and `compositionDefinition(project, sectionIndex)` for one section's sample on its base paper size. It starts at the original position even when printing starts below another section. The sample uses the bound values that fit. Unbound cells exist only in this view. Check `hasCompositionRecords(section)` before requesting a printed position.

For output, use `paginateComposition(project.data)`. Each item belongs to `item.sectionIndex ?? page.sectionIndex`. A section may occupy several pages or share one. Pass the actual sheet to `materializeComposition(project, project.data, sheet)` for either view and render with `compositionPart`. A design number is never a printed page index.

### Page layout document

See the [page layout guide](../../layout/publication.md) for definitions, printed pages and archive versions.

`PageLayoutProject.layout.sections` is the ordered list of definitions. A report section selects a report and a dataset. A pattern section selects a pattern and one or more datasets. A pattern's detail and heading reference the same registry of editable `ReportDocument` objects as a standalone report. Records never own report elements. Explicit workspace links are resolved once per file per operation by the caller. Supply an authorized resolver returning the editable template, data and optional layout options.

The next two fragments share `original`, a project with a first pattern section. Supply `summaryReport: ReportDocument`, `summaryData: DataSource` and a `resolve: LayoutReportResolver` for linked reports.

```ts
const original = await openPageLayout(file)
const project = insertLayoutReport(original, 1, summaryReport, summaryData)
const saved = savePageLayout(project)
const { document, pages } = await composePageLayout(project, fontId, options, resolve)
```

Use `insertLayoutPattern` with a zero-based position in the full section sequence, including standalone reports. The new section has its own data, ID, start and gap. Use `after` only immediately after a pattern. A placement does not inherit the original section's PDF artwork, offset, rules, underlay or fixed elements.

```ts
const first = original.layout.sections[0]
if (first?.kind !== 'pattern') throw new Error('Expected a pattern section')
const { patternId } = first
const shared = insertLayoutPattern(original, 1, {
  mode: 'reuse', patternId, start: 'page', gap: 0,
}, otherRows)
const resolved = await resolveLayoutReports(shared, resolve)
const separate = insertLayoutPattern(shared, 2, {
  mode: 'duplicate', patternId, start: 'after', gap: 6,
  copyReports: layoutPatternReportIds(shared.layout.patterns[patternId]!),
}, lastRows, resolved)
```

Reuse keeps the original grid and all report bindings. Duplicate creates a separate grid. Each selected report ID becomes one independent embedded report, even when used in multiple areas. Omitted IDs remain shared. Pass an empty `copyReports` array to keep all links. For copied external reports, `layout.reportOrigins` retains the original resource location for images and subreports. The report file itself is no longer needed by that copy. Resource access still requires authorization. Omit the input to design an unbound pattern. To supply data, pass a nonempty row array or an object with a nonempty `rows` array. Supply independent area inputs in `areaData`, keyed by area ID. Main, continuation, child and mirrored areas follow the pattern's data flow.

Each standalone report starts on a fresh sheet. Its actual page count determines the next pattern's first folio. Consecutive patterns can continue on one sheet. The page map uses zero-based definition indices. Pattern placement indices refer to the pattern projection, excluding standalone reports. Use `layoutComposition(project, resolved)` to edit grids and `pageLayoutFromComposition(view, project, resolved)` to apply changes. Updating a shared report updates every use of its ID. Edit workspace links at their source.

`openPageLayout` also reads TSP1, TSP3 and TSP5, preserving the composition’s single physical insertion anchor. New insertions use section order. The binary resources remain individually addressable. For large projects use `layoutSequence` and `paginateLayout` with actual report counts, then materialize the selected sheet. Full composition expands all assets.

For runtimes that limit a single Blob to 32-bit sizes, stream each Blob in `pageLayoutParts(project)` in order to a file. Use a range-backed reader with the true file size when opening the archive.

See [Margins](../template/structure.md#margins-local-to-pagesettings) for the four page edges.
