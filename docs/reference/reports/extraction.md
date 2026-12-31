---
type: reference
title: "Page analysis and source bindings"
description: "Public contracts for page analysis and source bindings."
package_version: "1.4.0"
---

# Page analysis and source bindings

[`tsreport-core`](../lookup.md) · [Workflow](../../layout/publication.md)

Import an approved PDF with `compositionText: true`. Give each page a unique `imageIdPrefix`. Validate the analysis with `compositionIssue` before extraction. Measure cells after placement. Each mark uses a local ID, center x/y, width, height (thousandths of the cell) and text or null for images. Use `compositionBindingIssue` before applying a complete response. Image statistics contain cell, local ID, page occurrence count of identical pixels, pixel width and height, transparency flag and opacity-weighted luminance deviation (null for fully transparent images). Statistics do not assign semantic roles.

A flat list such as `ids: [4, 5]` creates two independent values. Use `ids: [[4, 5], 8]` to join text runs 4 and 5 into one value and give run 8 its own value. IDs are local to one cell. Keep the source order inside a group. Use at least two distinct text IDs, never images or deeper arrays. The original artwork is preserved until a value changes. Edits respect grapheme boundaries and retain each run's origin. Longer edits distribute additional graphemes across runs in proportion to the original counts. Shorter edits leave unused runs unpainted. Keep color, units and related items separate.

## Runtime exports

### bindCompositionCells

```text
function bindCompositionCells(sheet: PageExtraction, page: CompositionPage, bindings: readonly CompositionBinding[]): void;
```

### compositionBindingIssue

```text
function compositionBindingIssue(cells: readonly CompositionCell[], bindings: readonly CompositionBinding[]): string | undefined;
```

### compositionCells

```text
function compositionCells(sheet: PageExtraction, page: CompositionPage): CompositionCell[];
```

### compositionEvidence

```text
function compositionEvidence(page: ImportedPage, analysis: PageAnalysis): PageEvidence;
```

### compositionImageStats

```text
function compositionImageStats(sheet: PageExtraction): CompositionImageStat[];
```

### compositionIssue

```text
function compositionIssue(analysis: PageAnalysis, width: number, height: number): string | undefined;
```

### compositionMarks

```text
function compositionMarks(page: Pick<ImportedPage, 'elements'>): Mark[];
```

### designBounds

```text
function designBounds(design: PageDesign, x: number, y: number): Bounds[] | undefined;
```

### emptyCompositionSlots

```text
function emptyCompositionSlots(page: PageEvidence): number[];
```

### extractCompositionPage

```text
function extractCompositionPage(page: ImportedPage, analysis: PageAnalysis, prefix: string): PageExtraction;
```

### inferPageSection

```text
function inferPageSection(pages: Observation[], name: string, first: number): {
  pattern: PagePattern;
  section: PageSection;
};
```

### matchPageSection

```text
function matchPageSection(pages: Observation[], name: string, first: number): {
  pattern: PagePattern;
  section: PageSection;
} | undefined;
```

### measureRuledTable

```text
function measureRuledTable(page: ImportedPage, plan: PageAnalysis): PageAnalysis | undefined;
```

### reconcilePageAnalyses

```text
function reconcilePageAnalyses(input: readonly PageEvidence[]): PageAnalysis[];
```

## Type-only exports

### CompositionBinding

```text
type CompositionBinding = {
  cell: number;
  role: string;
  ids: (number | number[])[];
};
```

### CompositionCell

```text
type CompositionCell = {
  cell: number;
  marks: CompositionMark[];
};
```

### CompositionImageStat

```text
type CompositionImageStat = [
  cell: number,
  id: number,
  occurrences: number,
  width: number,
  height: number,
  transparent: 0 | 1,
  luminanceDeviation: number | null
];
```

### CompositionMark

```text
type CompositionMark = [id: number, x: number, y: number, width: number, height: number, text: string | null];
```

### PageAnalysis

```text
interface PageAnalysis {
  columns: number;
  rows: number;
  left: number;
  top: number;
  pitchX: number;
  pitchY: number;
  /** Absolute row boundaries measured from the top of the page. */
  rowEdges?: number[];
  /** Absolute column boundaries measured from the left of the page. */
  columnEdges?: number[];
  /** Logical card count across the full width of each photographic row. */
  rowColumns?: number[];
  order: 'row' | 'column';
  /** Physical row order. P = content, H = heading, . = unused. */
  slots: string;
  fields: PageField[];
}
```

### PageEvidence

```text
interface PageEvidence {
  analysis: PageAnalysis;
  width: number;
  height: number;
  artwork: Float64Array;
  marks: readonly Pick<Mark, 'x' | 'y' | 'kind'>[];
}
```

### PageExtraction

```text
interface PageExtraction {
  master: GridMaster;
  slots: number[];
  records: PageRecord[];
  furniture: PageRecord;
  designs: PageComposition['designs'];
  images: PageComposition['images'];
  fields: PageField[];
}
```

### PageField

```text
interface PageField {
  name: string;
  kind: 'text' | 'image';
  /** Normalized field centre in a cell. */
  x: number;
  y: number;
}
```

## Referenced contracts

Local names used in signatures. Derive these through the exported members.

```text
interface Mark {
    kind: PageField['kind'];
    value: string;
    x: number;
    y: number;
    size: number;
}
type Bounds = {
    x: number;
    y: number;
    width: number;
    height: number;
};
type Observation = Pick<PageExtraction, 'master' | 'slots' | 'records' | 'furniture'>;
```
