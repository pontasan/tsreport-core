---
type: reference
title: "Check the finished layout"
description: "preflight, LayoutIssueCode, node paths and expectedText."
package_version: "1.4.0"
---

# Check the finished layout

Pass a RenderDocument and its fontMap. Supply one expected string per physical page. An empty array means no enabled check reported a finding.

[`tsreport-core`](../lookup.md) · [Diagnose final placement with preflight](../../development/preflight.md)

`preflight` checks image IDs against `document.images`. For publications, call [layoutInspection](publication.md#layoutinspection) separately. Its `missing-value` and `missing-image` issues use a field name as `path`. Pass `placements` from that inspection to `preflight` to attribute node findings to a zero-based `item` and optional `listing` revision ID. `placements[0]` describes page 1. Keep both issue arrays.

## Runtime exports

### preflight

```text
// Inspect the final placement without changing the render tree. Page numbers are one-based.
function preflight(document: RenderDocument, options?: PreflightOptions): LayoutIssue[];
```

## Type-only exports

### LayoutIssue

```text
interface LayoutIssue {
  code: LayoutIssueCode;
  page: number;
  path: string;
  item?: number;
  listing?: string;
  otherPath?: string;
  text?: string;
}
```

### LayoutIssueCode

```text
type LayoutIssueCode = 'missing-value' | 'missing-image' | 'outside-page' | 'clipped' | 'overlap' | 'missing-glyph' | 'small-text' | 'text-overflow' | 'empty-page' | 'unmeasured' | 'content-mismatch';
```

### PreflightPlacement

```text
interface PreflightPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  item: number;
  listing?: string;
}
```

### PreflightOptions

```text
interface PreflightOptions {
  placements?: readonly (readonly PreflightPlacement[])[];
  fontMap?: FontMap;
  minFontSize?: number;
  /** Expected concatenated text per page, in render order. */
  expectedText?: readonly string[];
}
```

A group with `textTruncated` produces a `text-overflow` issue at the group path. The issue can include the first retained text fragment. If all lines were dropped, identify the frame by page and path. Supply `placements` to locate the source item when it overlaps a unique placement.

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [FontMap](create.md)
