---
type: reference
title: "Check the finished layout"
description: "Run preflight on a RenderDocument before delivery."
package_version: "1.0.3"
---

# Check the finished layout

Run preflight on a RenderDocument before delivery. Supply a font map to check glyph coverage and measurements. An empty list means no issues were found by the enabled checks.

[Usage guide](../../development/preflight.md) · [Import rules](../lookup.md)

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
  /** Expected concatenated text per page, in render order. */
  expectedText?: readonly string[];
}
```

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [FontMap](create.md)
