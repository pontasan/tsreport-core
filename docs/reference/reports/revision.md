---
type: reference
title: "Pattern sharing, revisions and catalog rules"
description: "Public contracts for pattern sharing, revisions and catalog rules."
package_version: "1.3.0"
---

# Pattern sharing, revisions and catalog rules

[`tsreport-core`](../lookup.md) · [Workflow](../../layout/publication.md)

Use `canSharePatterns` before planning. Inspect matches and exclusions, then pass selected source IDs to `apply`. Tolerance uses points and size tolerance uses percent. For revisions choose stable key fields, dataset IDs and a batch ID. Inspect every change and provide exactly one decision per change, in order. Recompose the proposed result and check [placements](preflight.md) before saving.

## Runtime exports

### canSharePatterns

```text
function canSharePatterns(project: PageLayoutProject): boolean;
```

### catalogIndex

```text
function catalogIndex(pages: CompositionPage[], sections: PageSection[], field: string): {
  label: string;
  pages: string;
}[];
```

### planPatternSharing

```text
function planPatternSharing<A>(project: PageLayoutProject<A>, options?: number | {
  tolerance: number;
  sizeTolerance: number;
}, signal?: AbortSignal, progress?: (done: number, total: number) => void): Promise<PatternSharingPlan<A>>;
```

### planRevision

```text
function planRevision<A>(project: PageLayoutProject<A>, input: Values[], options: RevisionOptions): {
  changes: RevisionChange[];
  apply: (decisions: readonly RevisionDecision[]) => PageLayoutProject<A>;
};
```

### revisionRecords

```text
function revisionRecords(datasets: LayoutDatasets, key: string): PageRecord[];
```

### storeRevisionRows

```text
function storeRevisionRows(source: LayoutDatasets[string], rows: PageRecord[]): PageRecord[] | {
  rows: Record<string, unknown>[];
  recordMetadata: {
    sourceValues?: Record<string, unknown>;
    variant?: string;
    revision?: RevisionSource;
    vacant?: boolean;
    design: string;
    heading?: boolean;
    repeatDesigns?: Record<number, string>;
    placement?: GridItem;
  }[];
  parameters?: Record<string, unknown>;
  resources?: Record<string, Record<string, string>>;
};
```

### validateListingIds

```text
function validateListingIds(datasets: LayoutDatasets): void;
```

## Type-only exports

### CatalogRules

```text
interface CatalogRules {
  filter?: Condition;
  sort?: {
    field: string;
    descending?: boolean;
  };
  group?: {
    field: string;
    height?: number;
  };
  variants?: {
    when: Condition;
    pattern: string;
    placement?: GridItem;
  }[];
  height?: {
    field: string;
    text?: {
      fontId: string;
      fontSize: number;
      width: number;
      lineHeight?: number;
    };
    padding?: number;
    minimum?: number;
  };
  startSide?: 'recto' | 'verso' | 'left' | 'right';
  required?: string[];
  images?: string[];
  index?: string;
  reference?: {
    field: string;
    target: string;
    output: string;
  };
}
```

### PatternExclusion

```text
type PatternExclusion = 'structure' | 'fields' | 'geometry' | 'pagination' | 'artwork' | 'custom';
```

### PatternMatch

```text
interface PatternMatch {
  source: string;
  target: string;
  pages: number[];
  targetPages: number[];
  /** Largest displacement of a printed edge in points. */
  difference: number;
  /** Maximum spread of the original frame dimensions, in percent. */
  sizeDifference?: number;
}
```

### PatternSharingPlan

```text
interface PatternSharingPlan<A> {
  count: number;
  pageCount: number;
  matches: PatternMatch[];
  exclusions: {
    id: string;
    pages: number[];
    reason: PatternExclusion;
  }[];
  apply(selected?: ReadonlySet<string>): PageLayoutProject<A>;
}
```

### RevisionChange

```text
type RevisionChange = {
  dataset: string;
  listingId?: string;
  index: number;
  key: string;
  field?: string;
  kind: 'change' | 'conflict' | 'remove' | 'add' | 'move';
  before?: unknown;
  local?: unknown;
  incoming?: unknown;
  conflict: boolean;
};
```

### RevisionDecision

```text
type RevisionDecision = 'accept' | 'keep' | 'defer' | 'vacate';
```

### RevisionOptions

```text
interface RevisionOptions {
  fields: string[];
  datasets: string[];
  appendTo?: string;
  reorder?: boolean;
  batch: string;
}
```

### RevisionSource

```text
interface RevisionSource {
  fields: string[];
  key: string;
  original: Values;
  id: string;
}
```

## Referenced contracts

Local names used in signatures. Derive these through the exported members.

```text
type Values = PageRecord['values'];
type Condition = {
    field: string;
    equals: string | number | boolean;
};
```
