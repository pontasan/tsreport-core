---
type: reference
title: "Compose blocks, borders and barcodes"
description: "Use flowLayout for already positioned RenderNode arrays."
package_version: "1.0.3"
---

# Compose blocks, borders and barcodes

Use flowLayout for already positioned RenderNode arrays. Set block-relative coordinates. appendBorderNodes mutates its first argument. Barcode dimensions and quiet space must be planned by the caller.

[Usage guide](../../advanced/nodes.md) · [Import rules](../lookup.md)

## Runtime exports

### renderBarcode

```text
// Generate a RenderNode that draws a barcode
function renderBarcode(barcodeType: string, data: string, options: BarcodeOptions): RenderNode;
```

### appendBorderNodes

```text
function appendBorderNodes(children: RenderNode[], width: number, height: number, border: BorderDef): void;
```

### buildBackgroundRect

```text
// Background fill rectangle covering the decorated area.
function buildBackgroundRect(width: number, height: number, fill: string): RenderRect;
```

### lineStyleDash

```text
// Dash pattern for a line style (independent of line width).
function lineStyleDash(style: 'solid' | 'dashed' | 'dotted' | undefined): number[] | undefined;
```

### flowLayout

```text
function flowLayout(blocks: FlowBlock[], settings: FlowPageSettings, decorator?: FlowPageDecorator): RenderDocument;
```

## Type-only exports

### BarcodeOptions

```text
interface BarcodeOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  showText?: boolean;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
}
```

### FlowBlock

```text
interface FlowBlock {
  /** Block height (pt) */
  height: number;
  /** Render nodes (coordinates relative to the block's top-left corner) */
  children: RenderNode[];
  /** true: do not split; move to the next page */
  keepTogether?: boolean;
}
```

### FlowPageSettings

```text
interface FlowPageSettings {
  width: number;
  height: number;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
}
```

### FlowPageInfo

```text
interface FlowPageInfo {
  pageIndex: number;
  totalPages: number;
  contentWidth: number;
  contentHeight: number;
}
```

### FlowPageDecorator

```text
type FlowPageDecorator = (info: FlowPageInfo) => RenderNode[];
```

## Referenced contracts

* [RenderRect](../render/shapes.md)
* [RenderDocument, RenderNode](../render/tree.md)
* [BorderDef](../template/text.md)
