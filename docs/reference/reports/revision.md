---
type: reference
title: "Pattern sharing, revisions and catalog rules"
description: "CatalogRules, LayoutFlow, LayoutCondition, LayoutConflictError, ReportFit, pattern sharing and revisions."
package_version: "1.4.0"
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

Array sources retain the supplied records. Object sources store each record's `values` in `rows` and the remaining properties in `recordMetadata` at the same index. Keep both arrays aligned. See [local measurement types](patterns.md#referenced-contracts).

```text
function storeRevisionRows(source: LayoutDatasets[string], rows: PageRecord[]): PageRecord[] | {
  rows: Record<string, unknown>[];
  recordMetadata: {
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

### LayoutConflictError

```text
class LayoutConflictError extends Error {
  readonly kind: 'page' | 'detail';
  readonly rules: number[];
  constructor(kind: 'page' | 'detail', rules: number[], message: string);
}
```

## Type-only exports

### CatalogRules

```text
interface CatalogRules {
  flow?: LayoutFlow;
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

### LayoutCondition

`missing` tests for an absent field (`undefined`). `empty` matches only the empty string. Use `eq` with `value: null` for JSON null. To accept all three use `{ any: [{ field: "photo", op: "missing" }, { field: "photo", op: "empty" }, { field: "photo", op: "eq", value: null }] }`. Whitespace is a string value.

```text
type LayoutCondition = {
  field: string;
  op: 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge' | 'contains' | 'in' | 'between' | 'empty' | 'missing';
  value?: Value | Value[];
} | {
  expression: string;
} | {
  all: LayoutCondition[];
} | {
  any: LayoutCondition[];
} | {
  not: LayoutCondition;
};
```

### LayoutDecision

```text
interface LayoutDecision {
  when: LayoutCondition;
  disabled?: boolean;
  name?: string;
}
```

### LayoutDetail

```text
interface LayoutDetail extends LayoutDecision {
  report?: string;
  area?: string;
  placement?: GridItem;
}
```

### LayoutFlow

Assign to `CatalogRules.flow` on a pattern section. See [typed filter, sort and column span example](../../layout/publication.md#conditional-layouts) and [expression scope and precedence](../../layout/publication.md#rule-scope-and-precedence). Use `flow.filter` for a `LayoutCondition`, including an expression. The top-level `CatalogRules.filter` tests equality only.

Do not combine `sort` with a nonempty `flow.sort`, `group` with nonempty `flow.groups`, or `variants` with nonempty `flow.details`. These combinations throw `Conflicting layout rules`. The local `Value` alias is defined under [referenced contracts](#referenced-contracts). Derive a parameter value as `NonNullable<LayoutFlow['parameters']>[string]`.

```text
interface LayoutFlow {
  lockPositions?: boolean;
  parameterTypes?: Record<string, LayoutParameter>;
  fitReports?: ReportFit[];
  /** Measure text at the selected cell width, after spanning and before committing its row. */
  fitText?: {
    field: string;
    fontId: string;
    fontSize: number;
    inset?: number;
    padding?: number;
    minimum?: number;
  };
  parameters?: Record<string, Value>;
  calculate?: Record<string, string>;
  filter?: LayoutCondition;
  sort?: LayoutOrder[];
  groups?: LayoutGroup[];
  sum?: string[];
  total?: string;
  pages?: (LayoutDecision & {
    pattern: string;
  })[];
  details?: LayoutDetail[];
  match?: 'exclusive' | 'first';
  insert?: {
    every: number;
    report: string;
    includeLast?: boolean;
    height?: number;
  };
  pageFields?: string[];
  fill?: string;
  balance?: boolean;
  multiple?: number;
}
```

### LayoutGroup

```text
interface LayoutGroup extends LayoutOrder {
  header: string;
  footer?: string;
  height?: number;
  breakBefore?: GridItem['breakBefore'];
  keep?: number;
}
```

### LayoutOrder

```text
interface LayoutOrder {
  field: string;
  descending?: boolean;
  emptyLast?: boolean;
  order?: Value[];
  locale?: string;
}
```

### LayoutParameter

```text
interface LayoutParameter {
  type: 'string' | 'boolean' | 'number';
  required?: boolean;
}
```

### ReportFit

```text
interface ReportFit {
  report: string;
  maximum: number;
  minimum?: number;
  /** Maximum reductions from the original typography in points. */
  letter?: number;
  line?: number;
  size?: number;
}
```

## Referenced contracts

Local names used in signatures. Derive these through the exported members.

```text
type Value = string | number | boolean | null;
type Values = PageRecord['values'];
type Condition = {
    field: string;
    equals: string | number | boolean;
};
```
