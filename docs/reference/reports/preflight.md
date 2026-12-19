---
type: reference
title: "Check the finished layout"
description: "preflight, LayoutIssueCode, node paths and expectedText."
package_version: "1.0.4"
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
  otherPath?: string;
  text?: string;
}
```

### LayoutIssueCode

```text
type LayoutIssueCode = 'outside-page' | 'clipped' | 'overlap' | 'missing-glyph' | 'small-text' | 'text-overflow' | 'empty-page' | 'unmeasured' | 'content-mismatch';
```

### PreflightOptions

```text
interface PreflightOptions {
  fontMap?: FontMap;
  minFontSize?: number;
  expectedText?: readonly string[]; // Expected concatenated text per page, in render order.
}
```

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [FontMap](create.md)
