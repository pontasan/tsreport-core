---
type: reference
title: "Build a subject index"
description: "Collect page references after layout, group terms, merge ranges and order readings."
package_version: "1.1.0"
---

# Build a subject index

Added in 1.1.0 (`buildSubjectIndex`).

1. Collect one marker per occurrence after pagination. Supply positive safe integer pages using one consistent numbering scheme. Skip repeated headings. Use a nonempty path for nested topics, and an optional `sortKey` for readings, punctuation or language-specific order. Equal displayed labels at the same level under one parent share an entry. Conflicting explicit readings for that entry throw.
2. Pass markers to `buildSubjectIndex` in any order. Overlapping inclusive ranges and duplicate pages merge. Adjacent pages stay separate unless `mergeConsecutive` is true. The default sort compares UTF-16 code units. Supply `compare` for a custom order. Equal sort keys use the displayed labels to break ties. Cross-reference labels are sorted and deduplicated within each list. The caller resolves their targets.
3. Traverse the returned tree to format page numbers and cross-references. The function returns data only. To paginate these entries, create a heading record per non-leaf topic and use [grid pagination](grid.md) with `keepWithNext`. Rebuild the index whenever pagination changes. If inserting the index before the entries changes their numbers, recompute until stable.

```ts
import { buildSubjectIndex, layoutGrid } from 'tsreport-core'

const pages = layoutGrid(['A-2', 'A-1', 'A-2'], {
  master: { width: 210, height: 100, columns: 2, rows: 1 },
})
const markers = pages.flatMap(page => page.items.filter(c => !c.repeated).map(c => ({
  path: ['A', { label: c.record, sortKey: c.record.replace(/-/g, '') }],
  reference: page.number,
})))
const index = buildSubjectIndex(markers, { mergeConsecutive: true })
// A-1 points to page 1. A-2 has one interval from page 1 through page 2.
```

## Runtime exports

### buildSubjectIndex

```text
function buildSubjectIndex(markers: Iterable<IndexMarker>, options?: SubjectIndexOptions): SubjectIndexEntry[];
```

## Type-only exports

### IndexTerm

```text
interface IndexTerm {
  label: string;
  sortKey?: string;
}
```

### IndexPageRange

```text
interface IndexPageRange {
  start: number;
  end: number;
}
```

### IndexMarker

```text
interface IndexMarker {
  path: readonly (string | IndexTerm)[];
  reference: number | IndexPageRange | {
      see: string;
  } | {
      seeAlso: string;
  };
}
```

### SubjectIndexOptions

```text
interface SubjectIndexOptions {
  /** Compares readings at each level and the labels of cross-references. */
  compare?: (a: string, b: string) => number;
  /** Combine adjoining page intervals in addition to overlapping intervals. */
  mergeConsecutive?: boolean;
}
```

### SubjectIndexEntry

```text
interface SubjectIndexEntry extends IndexTerm {
  pages: IndexPageRange[];
  see: string[];
  seeAlso: string[];
  children: SubjectIndexEntry[];
}
```
