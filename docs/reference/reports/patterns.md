---
type: reference
title: "Patterns, areas and bound records"
description: "Public contracts for patterns, areas and bound records."
package_version: "1.3.0"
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

```text
function areaDataSource(data: CompositionData, sectionIndex: number, areaId: string): CompositionArea;
```

### assembleComposition

```text
function assembleComposition(input: SheetObservation[]): CompositionData;
```

### bindLayoutRows

```text
function bindLayoutRows<Audit = unknown>(project: CompositionProject<Audit>, sectionIndex: number, input: unknown, prototype: PageRecord, areaId?: string): Promise<CompositionProject<Audit>>;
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
function compositionDefinition(project: CompositionProject, sectionIndex: number): CompositionPage;
```

### compositionFieldElements

```text
function compositionFieldElements(project: CompositionProject, design: string, replaced?: readonly string[]): Promise<{
  name: string;
  item: TemplateElement;
}[]>;
```

### compositionPart

```text
function compositionPart(page: CompositionPage, book: Pick<PageComposition, 'designs' | 'images'> & Partial<Pick<PageComposition, 'patterns'>>, font: string, options?: CreateReportOptions, reportOptions?: (id: string) => CreateReportOptions): ReportBookPart;
```

### emptyLayout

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
function paginateComposition(book: Pick<PageComposition, 'patterns' | 'sections'>, first?: number): CompositionPage[];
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
  pattern?: string;
  master: GridMaster;
  number: number;
  furniture?: PageRecord;
  sectionIndex?: number;
  items: {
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
