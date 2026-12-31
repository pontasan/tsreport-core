---
type: reference
title: "Page layout documents and print plans"
description: "Public contracts for page layout documents and print plans."
package_version: "1.4.0"
---

# Page layout documents and print plans

[`tsreport-core`](../lookup.md) · [Workflow](../../layout/publication.md)

Start with [a complete example](../../layout/publication.md). Resolve file references before projecting an existing layout. Keep the parent when converting back. The position in the full section sequence includes standalone reports. The position in a projected composition counts only patterns. `DesignUnderlay` belongs to `reportModel`.

A live layout can map dataset keys to workspace JSON files with `layout.dataFiles`. Use the owning section’s `dataKey` or an independent area’s `areaDataKeys[areaId]`. A continuation uses its source area’s key. The host reads the file and refreshes rows with `bindLayoutRows`. Preserve the parent when calling `pageLayoutFromComposition` to retain links.

`freezeLayout` moves these references to `layout.snapshot.dataFiles`. Print from the captured datasets without reading workspace files. When editing resumes, restore the references to `layout.dataFiles` and remove `layout.snapshot` together.

## Runtime exports

### bindLayoutReport

```text
function bindLayoutReport<A>(project: PageLayoutProject<A>, patternId: string, area: string | undefined, kind: 'detail' | 'heading', reportId: string): PageLayoutProject<A>;
```

### composeLayoutBook

```text
function composeLayoutBook(input: PageLayoutBook, font: string, options?: CreateReportOptions, reportOptions?: (reportId: string) => CreateReportOptions): {
  document: RenderDocument;
  pages: LayoutPage[];
};
```

### composePageLayout

`font` is for editable design fields from extraction. Register fonts used by embedded reports under their own IDs. See [report binding and measurement](../../layout/publication.md#switching-reports-and-measuring-content).

```text
function composePageLayout(project: PageLayoutProject, font: string, options?: CreateReportOptions, resolve?: LayoutReportResolver): Promise<{
  document: RenderDocument;
  pages: LayoutPage[];
}>;
```

### freezeLayout

```text
function freezeLayout<A>(project: PageLayoutProject<A>, resolved: ResolvedLayoutReports, resources: LayoutResources): PageLayoutProject<A>;
```

### insertLayoutPattern

```text
function insertLayoutPattern<A>(project: PageLayoutProject<A>, index: number, settings: LayoutPatternPlacement | {
  mode: 'new';
  master: PagePattern['master'];
  start: 'page' | 'after';
  gap: number;
}, input?: unknown, resolved?: ResolvedLayoutReports): PageLayoutProject<A>;
```

### insertLayoutReport

String arguments refer to existing report and dataset keys. For a file link use a `ReportReference` object.

```text
function insertLayoutReport<A>(project: PageLayoutProject<A>, index: number, report: ReportReference | ReportDocument | string, data?: DataSource | string): PageLayoutProject<A>;
```

### layoutComposition

```text
function layoutComposition<Audit>(project: PageLayoutProject<Audit>, resolved?: ResolvedLayoutReports, fonts?: FontMap, images?: LayoutFitImages): CompositionProject<Audit>;
```

### layoutInspection

```text
function layoutInspection(pages: LayoutPage[], sections: PageSection[]): {
  placements: (PreflightPlacement & {
    id: string | undefined;
  })[][];
  issues: LayoutIssue[];
};
```

### layoutPatternReportIds

```text
function layoutPatternReportIds(pattern: LayoutPattern): string[];
```

### layoutReportInput

```text
function layoutReportInput(project: PageLayoutProject, section: LayoutReportSection, resolved: ResolvedLayoutReports): ReportBookInput;
```

### layoutSequence

```text
function layoutSequence(project: PageLayoutProject, resolved: ResolvedLayoutReports): Pick<PageLayoutBook, 'sequence' | 'legacy'>;
```

### layoutUnderlaysForSections

```text
function layoutUnderlaysForSections(underlays: LayoutUnderlay[], sections: LayoutSection[]): LayoutUnderlay[];
```

### measureLayoutReports

```text
function measureLayoutReports(input: LayoutPlanInput, options: (reportId: string) => CreateReportOptions): Record<number, number>;
```

### moveLayoutSection

```text
function moveLayoutSection<A>(project: PageLayoutProject<A>, from: number, to: number): PageLayoutProject<A>;
```

### openPageLayout

```text
function openPageLayout<Audit = unknown>(file: Blob): Promise<PageLayoutProject<Audit>>;
```

### pageLayoutFromComposition

```text
function pageLayoutFromComposition<Audit>(project: CompositionProject<Audit>, previous?: PageLayoutProject<Audit>, resolved?: ResolvedLayoutReports): PageLayoutProject<Audit>;
```

### pageLayoutFromReports

```text
function pageLayoutFromReports<A = unknown>(files: readonly ReportReference[]): PageLayoutProject<A>;
```

### pageLayoutParts

```text
function pageLayoutParts(project: PageLayoutProject): Blob[];
```

### paginateLayout

```text
function paginateLayout(input: LayoutPlanInput, reportPages: ReportMeasure, output?: (sheet: CompositionPage) => void, fonts?: FontMap): LayoutPage[];
```

### preparePageLayout

```text
function preparePageLayout(project: PageLayoutProject, resolved: ResolvedLayoutReports, fonts?: FontMap, images?: LayoutFitImages): Promise<PageLayoutBook>;
```

### removeLayoutReport

```text
function removeLayoutReport<A>(project: PageLayoutProject<A>, index: number): PageLayoutProject<A>;
```

### renderLayoutPart

```text
function renderLayoutPart(part: ReportBookInput, offset: number, total: number): RenderDocument;
```

### resolveLayoutReports

```text
function resolveLayoutReports(project: PageLayoutProject, resolve?: LayoutReportResolver): Promise<ResolvedLayoutReports>;
```

### savePageLayout

```text
function savePageLayout(project: PageLayoutProject): Blob;
```

### validatePageLayout

```text
function validatePageLayout(project: PageLayoutProject): void;
```

### layoutPatternLimits

```text
function layoutPatternLimits(layout: PageLayout, index: number, area?: string): {
  x: number; y: number; right: number; bottom: number; minWidth: number; minHeight: number;
};
```

### layoutPatternFrame

```text
function layoutPatternFrame(layout: PageLayout, index: number, area?: string): LayoutFrame;
```

### setLayoutPatternFrame

```text
function setLayoutPatternFrame<A>(project: PageLayoutProject<A>, index: number, frame: LayoutFrame, area?: string): PageLayoutProject<A>;
```

### resolveLayoutFitImages

```text
function resolveLayoutFitImages(project: PageLayoutProject, resolved: ResolvedLayoutReports, load: (report: string, ref: string) => Promise<string | Uint8Array | null>): Promise<LayoutFitImages>;
```

### setLayoutPositionLock

```text
function setLayoutPositionLock<A>(project: PageLayoutProject<A>, sheets: CompositionPage[], sheet: CompositionPage, index: number, locked: boolean): PageLayoutProject<A>;
```

## Type-only exports

### LayoutDataSource

```text
type LayoutDataSource = DataSource & {
  recordMetadata?: Omit<PageRecord, 'values'>[];
};
```

### LayoutDatasets

```text
type LayoutDatasets = Record<string, PageRecord[] | LayoutDataSource>;
```

### LayoutFitImages

```text
type LayoutFitImages = Record<string, Record<string, string | Uint8Array>>;
```

### LayoutFrame

```text
interface LayoutFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### LayoutPage

```text
type LayoutPage = {
  kind: 'pattern';
  definition: number;
  sheet: CompositionPage;
} | {
  kind: 'report';
  definition: number;
  reportId: string;
  page: number;
} | {
  kind: 'legacy';
  page: number;
};
```

### LayoutPattern

```text
type LayoutPattern = PagePattern & {
  reports?: LayoutReportBinding & {
    areas?: Record<string, LayoutReportBinding>;
  };
};
```

### LayoutPatternPlacement

```text
type LayoutPatternPlacement = {
  patternId: string;
  start: 'page' | 'after';
  gap: number;
  areaData?: Record<string, unknown>;
} & ({
  mode: 'reuse';
} | {
  mode: 'duplicate';
  copyReports: readonly string[];
});
```

### LayoutPatternSection

```text
type LayoutPatternSection = {
  offset?: PageSection['offset'];
  rules?: CatalogRules;
  id: string;
  kind: 'pattern';
  patternId: string;
  dataKey: string;
  areaDataKeys?: Record<string, string>;
  start?: 'after' | 'page';
  gap?: number;
  furniture: PageRecord[];
};
```

### LayoutPlanInput

```text
type LayoutPlanInput = Pick<PageLayoutBook, 'sequence' | 'legacy'> & {
  book: Pick<PageComposition, 'patterns' | 'sections'>;
};
```

### LayoutReportBinding

```text
type LayoutReportBinding = {
  detail?: string;
  heading?: string;
  replaced?: AreaTemplates['replaced'];
};
```

### LayoutReportResolver

```text
type LayoutReportResolver = (file: ReportReference) => ResolvedLayoutReport | Promise<ResolvedLayoutReport>;
```

### LayoutReportSection

```text
type LayoutReportSection = {
  id: string;
  kind: 'report';
  reportId: string;
  dataKey?: string;
};
```

### LayoutResources

```text
type LayoutResources = {
  images: Record<string, Uint8Array | string | null>;
  subreports: Record<string, {
    template: ReportTemplate;
    fontIds: string[];
  } | null>;
};
```

### LayoutSection

```text
type LayoutSection = LayoutPatternSection | LayoutReportSection;
```

### LayoutSnapshot

```text
type LayoutSnapshot = LayoutResources & {
  dataFiles?: Record<string, ReportReference>;
  reports: Record<string, {
    file: ReportReference;
    template: ReportDocument;
    data: DataSource;
    workingDirectory?: string;
  }>;
};
```

### LayoutUnderlay

```text
interface LayoutUnderlay extends DesignUnderlay<Blob> {
  sectionId: string;
}
```

### PageLayout

```text
interface PageLayout {
  dataFiles?: Record<string, ReportReference>;
  snapshot?: LayoutSnapshot;
  version: 2 | 3;
  /** Resource bases for editable reports copied from files. */
  reportOrigins?: Record<string, ReportReference>;
  reports: Record<string, ReportDocument | ReportReference>;
  patterns: Record<string, LayoutPattern>;
  sections: LayoutSection[];
}
```

### PageLayoutBook

```text
interface PageLayoutBook {
  book: PageComposition;
  sequence: (ReportEntry | PatternEntry)[];
  legacy?: {
    before: number;
    input: ReportBookInput;
  };
}
```

### PageLayoutProject

```text
interface PageLayoutProject<Audit = unknown> {
  layout: PageLayout;
  datasets: LayoutDatasets;
  assets: Blob[];
  underlays?: LayoutUnderlay[];
  audit: Audit[];
  /** Physical anchors exist only in imported first-generation archives. */
  legacyInsertion?: CompositionProject['insertion'];
}
```

### ResolvedLayoutReport

```text
type ResolvedLayoutReport = {
  template: ReportDocument;
  data: DataSource;
  options?: CreateReportOptions;
};
```

### ResolvedLayoutReports

```text
type ResolvedLayoutReports = Record<string, ResolvedLayoutReport>;
```

## Referenced contracts

Local names used in signatures. Derive these through the exported members.

```text
type ReportEntry = {
    kind: 'report';
    sectionId: string;
    reportId: string;
    input: ReportBookInput;
};
type PatternEntry = {
    kind: 'pattern';
    sectionId: string;
    index: number;
};
type ReportMeasure = (part: ReportBookInput, reportId: string, definition: number, offset: number) => number;
```
