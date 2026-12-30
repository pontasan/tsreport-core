---
type: reference
title: "Check the finished layout"
description: "preflight, LayoutIssueCode, node paths and expectedText."
package_version: "1.3.0"
---

# Check the finished layout

Pass a RenderDocument and its fontMap. Supply one expected string per physical page. An empty array means no enabled check reported a finding.

[`tsreport-core`](../lookup.md) · [Diagnose final placement with preflight](../../development/preflight.md)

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

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [FontMap](create.md)
