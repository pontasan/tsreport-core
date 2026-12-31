---
type: reference
title: "Patterns, areas and bound records"
description: "Public contracts for patterns, areas and bound records."
package_version: "1.4.0"
---

# Patterns, areas and bound records

[`tsreport-core`](../lookup.md) · [Workflow](../../layout/publication.md)

Use [grid placement](grid.md) to choose a fill order, bind rows to a pattern and set continuation areas. Use [page layout documents](publication.md) for a publication with standalone reports. `readComposition` consumes an already decoded archive. Use `openComposition` for a legacy composition Blob or `openPageLayout` for a saved publication.

## Runtime exports

### applyCompositionEdit

```text
function applyCompositionEdit(original: ReportDocument, edited: ReportDocument, width: number, height: number): ReportDocument;
```

### areaDataSource

Pass `patternId` to resolve an alternate page pattern. Without it the section’s base pattern is used. A continuation resolves to the area that owns its records.

```text
function areaDataSource(data: CompositionData, sectionIndex: number, areaId: string, patternId?: string): CompositionArea;
```

### assembleComposition

```text
function assembleComposition(input: SheetObservation[]): CompositionData;
```

### bindLayoutRows

For new JSON data use `{ design: 'blank', values: {} }` as the prototype. Other design IDs refer to existing extracted artwork. For imported designs use the source record as prototype.

Use the returned project. Supply a nonempty array of objects or `{ rows: [...] }`. A continuation updates the owning source. Release fixed positions before replacement. Existing heading records require the complete section JSON.

When replacing main rows in a measured section (`cells`, `measured` or `fitted`), pass `remeasure` as argument six. Use `undefined` for argument five if there is no area ID. The callback receives the updated project and must return the project with fresh measurements before validation. See [measurement inputs](../../layout/publication.md#switching-reports-and-measuring-content).

```text
function bindLayoutRows<Audit = unknown>(project: CompositionProject<Audit>, sectionIndex: number, input: unknown, prototype: PageRecord, areaId?: string, remeasure?: (updated: CompositionProject<Audit>) => Promise<CompositionProject<Audit>>): Promise<CompositionProject<Audit>>;
```

### commonReportFields

```text
function commonReportFields(project: CompositionProject, pattern: string, area?: string, tolerance?: number): Promise<{
  count: number;
  differences: Map<string, number>;
  fields: {
    name: string;
    item: TemplateElement;
  }[];
  excluded: string[];
}>;
```

### composePages

```text
function composePages(book: PageComposition, font: string, options?: CreateReportOptions, insertions?: {
  index: number;
  report: ReportBookInput;
}[]): RenderDocument;
```

### composeProject

```text
function composeProject(project: CompositionProject, font: string, options?: CreateReportOptions, resolve?: (file: ReportReference) => ReportBookInput | Promise<ReportBookInput>): Promise<RenderDocument>;
```

### compositionAreas

```text
function compositionAreas(project: CompositionProject, id: string): CompositionArea[];
```

### compositionDefinition

```text
function compositionDefinition(project: CompositionProject, sectionIndex: number, printed?: readonly CompositionPage[]): CompositionPage;
```

For measured reports, pass the pattern sheets from `paginateLayout` to reuse their placement decisions, including the physical folio in mixed documents. The sample uses the first sheet containing this section and base pattern. Empty areas retain editable slots with `record.vacant`.

### compositionFieldElements

```text
function compositionFieldElements(project: CompositionProject, design: string, replaced?: readonly string[]): Promise<{
  name: string;
  item: TemplateElement;
}[]>;
```

### compositionPart

Use the book returned by `materializeComposition`. It compiles the editable reports in `CompositionProject.ruleReports` into `PageComposition.ruleReports` for records that select a report by ID. Preserve the parent project with `savePageLayout` when saving a publication with a report registry.

```text
function compositionPart(page: CompositionPage, book: Pick<PageComposition, 'designs' | 'images' | 'ruleReports'> & Partial<Pick<PageComposition, 'patterns'>>, font: string, options?: CreateReportOptions, reportOptions?: (id: string) => CreateReportOptions): ReportBookPart;
```

### emptyLayout

Creates one empty section at index 0 pointing to `data.patterns.pattern1`. The master has no explicit `order`. The grid fills rows by default. Set `master.order = 'column'` to fill down each column. Read the ID from `data.sections[0]!.pattern` when working with an existing layout.

```text
function emptyLayout<Audit = unknown>(width: number, height: number, columns: number, rows: number): CompositionProject<Audit>;
```

### fitCompositionTemplate

```text
function fitCompositionTemplate(document: ReportDocument, width: number, height: number): ReportDocument;
```

### hasCompositionRecords

```text
function hasCompositionRecords(section: PageSection): boolean;
```

### insertCompositionSection

```text
function insertCompositionSection<Audit>(project: CompositionProject<Audit>, after: number, settings: {
  columns: number;
  rows: number;
  start: 'after' | 'page';
  gap: number;
}, input: unknown): Promise<CompositionProject<Audit>>;
```

### materializeComposition

```text
function materializeComposition(project: CompositionProject, data?: CompositionData, only?: number | CompositionPage): Promise<PageComposition>;
```

### openComposition

```text
function openComposition<Audit = unknown>(file: Blob): Promise<CompositionProject<Audit>>;
```

### packAssets

```text
function packAssets(assets: SheetAssets): Promise<Blob>;
```

### paginateComposition

```text
function paginateComposition(book: Pick<PageComposition, 'patterns' | 'sections'>, first?: number, fonts?: FontMap): CompositionPage[];
```

### paginateSection

```text
function paginateSection(pattern: PagePattern, records: PageRecord[], first?: number): GridPage<PageRecord>[];
```

### placementPreview

```text
function placementPreview<Audit = unknown>(project: CompositionProject<Audit>): CompositionProject<Audit>;
```

### readComposition

```text
function readComposition<Audit>(archive: LayoutArchive<Audit>): CompositionProject<Audit>;
```

### regroupCompositionPage

```text
function regroupCompositionPage<Audit>(project: CompositionProject<Audit>, sectionIndex: number, areas: CompositionArea[], analysis: PageAnalysis): Promise<CompositionProject<Audit>>;
```

### saveComposition

```text
function saveComposition(project: CompositionProject): Blob;
```

### setCompositionAreas

```text
function setCompositionAreas<Audit>(project: CompositionProject<Audit>, id: string, areas: CompositionArea[]): CompositionProject<Audit>;
```

### unpackAssets

```text
function unpackAssets(blob: Blob): Promise<SheetAssets>;
```

### validateComposition

```text
function validateComposition(project: CompositionProject): CompositionPage[];
```

## Type-only exports

### AreaSource

```text
type AreaSource = {
  type: 'main';
} | {
  type: 'independent';
} | {
  type: 'continue';
  from: string;
} | {
  type: 'same';
  from: string;
} | {
  type: 'children';
  from: string;
  field: string;
};
```

### AreaTemplates

```text
type AreaTemplates = {
  /** Identity of the parent definitions for an editable projection. */
  reportIds?: Partial<Record<'detail' | 'heading', string>>;
  linked?: Partial<Record<'detail' | 'heading', {
    id: string;
    options?: CreateReportOptions;
  }>>;
  detail?: ReportDocument;
  heading?: ReportDocument;
  replaced?: Partial<Record<'detail' | 'heading', string[]>>;
};
```

### CompositionArea

```text
interface CompositionArea extends GridMaster {
  id: string;
  x: number;
  y: number;
  source: AreaSource;
  content?: PagePattern['content'];
}
```

### CompositionData

```text
type CompositionData = Pick<PageComposition, 'sections' | 'patterns'>;
```

### CompositionPage

```text
interface CompositionPage {
  decision?: number;
  pattern?: string;
  master: GridMaster;
  number: number;
  furniture?: PageRecord;
  sectionIndex?: number;
  items: {
    sectionOrigin?: { x: number; y: number };
    columnSpan?: number; // Resolved span in the owning grid, including full-width placements.
    pattern?: string;
    sectionIndex?: number;
    area?: string;
    record: PageRecord;
    x: number;
    y: number;
    width: number;
    height: number;
    row: number;
    column: number;
    repeated?: true;
    repeatDesign?: string;
  }[];
}
```

### CompositionProject

```text
type CompositionProject<Audit = unknown> = {
  data: CompositionData;
  audit: Audit[];
  assets: Blob[];
  ruleReports?: Record<string, AreaTemplates>;
  templates?: Record<string, PatternTemplates>;
  insertion?: {
    before: number;
    file: ReportReference;
  };
};
```

### PageComposition

```text
interface PageComposition {
  ruleReports?: Record<string, NonNullable<PagePattern['content']>>;
  patterns: Record<string, PagePattern>;
  sections: PageSection[];
  designs: Record<string, PageDesign>;
  images: Record<string, Uint8Array>;
}
```

### PageDesign

```text
interface PageDesign {
  elements: ElementDef[];
  /** Keys are paths into the element tree, including enclosing frames. */
  fields: Record<string, string>;
  styles: StyleDef[];
  /** Ordered source runs for a single editable text value. */
  textGroups?: Record<string, {
    paths: string[];
    pieces: string[];
  }>;
  /** Semantic names were attached directly to the source elements. */
  directFields?: boolean;
  /** Depth-first paint positions in the source page, including shared frames. */
  paint?: {
    source: string;
    indices: number[];
  };
}
```

### PagePattern

```text
type PagePattern = {
  areas?: CompositionArea[];
  content?: {
    linked?: Partial<Record<'detail' | 'heading', {
      id: string;
      options?: CreateReportOptions;
    }>>;
    detail?: ReportTemplate;
    heading?: ReportTemplate;
    replaced?: Partial<Record<'detail' | 'heading', string[]>>;
  };
  master: GridMaster;
  left?: GridMaster;
  right?: GridMaster;
  keep: number;
  repeat: boolean;
  spacing: 'compact' | 'holes' | 'facing' | 'facing-left';
};
```

### PageRecord

```text
interface PageRecord {
  /** The source design binds multiple text runs to one field. */
  groupedText?: true;
  report?: string;
  generated?: boolean;
  decisions?: number[];
  locks?: {
    section: string;
    page: number;
    row: number;
    column: number;
    area?: string;
    pattern: string;
  }[];
  fitCells?: FitCells;
  fit?: CellMetrics;
  measuredByWidth?: Record<string, number>;
  sourceValues?: Record<string, unknown>;
  variant?: string;
  revision?: RevisionSource;
  vacant?: boolean;
  design: string;
  values: Record<string, unknown>;
  heading?: boolean;
  /** Repeated heading artwork by zero-based sheet within this section. */
  repeatDesigns?: Record<number, string>;
  placement?: GridItem;
}
```

### PageSection

```text
interface PageSection {
  /** Edge shifts in points. Omitted far edges follow the origin (translation). */
  offset?: Offset & {
    left?: Offset;
    right?: Offset;
  };
  rules?: CatalogRules;
  measured?: number[];
  cells?: FitCells[];
  fitSources?: Record<string, FitSource>;
  fitBindings?: Record<string, string>;
  fitted?: Record<string, number>[];
  sectionId?: string;
  start?: 'page' | 'after';
  gap?: number;
  pattern: string;
  records: PageRecord[];
  areaRecords?: Record<string, PageRecord[]>;
  furniture: PageRecord[];
}
```

### PatternTemplates

```text
type PatternTemplates = AreaTemplates & {
  areas?: Record<string, AreaTemplates>;
};
```

### ReportReference

```text
type ReportReference = {
  workspace: string;
  path: string;
};
```

### SheetAssets

```text
type SheetAssets = Pick<PageComposition, 'designs' | 'images'>;
```

### SheetObservation

```text
type SheetObservation = Omit<PageExtraction, 'designs' | 'images'>;
```

## Referenced contracts

Use `reportModel.TemplateElement` for editable elements. Derive the archive input from `Parameters<typeof readComposition>[0]`.

Measurement types are local to the implementation. For public code use `NonNullable<PageRecord['fit']>`, `NonNullable<PageRecord['fitCells']>` and `NonNullable<PageSection['fitSources']>[string]` respectively. Recompute measurements after changing data or resources.

```text
interface CellMetrics {
  height: number;
  letter: number;
  line: number;
  size: number;
  leading: Record<string, number>;
}
type FitCells = Record<string, Record<string, CellMetrics | string>>;
type FitSource = { template: ReportTemplate; options?: CreateReportOptions };
```

```text
type Offset = {
    x: number;
    y: number;
    endX?: number;
    endY?: number;
};
```

```text
type LayoutArchive<Audit> = {
    version: number;
    header: unknown;
    audit: Audit[];
    assets: Blob[];
    attachments: Blob[];
};
```
