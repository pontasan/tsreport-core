---
type: reference
title: "Compose blocks, borders and barcodes"
description: "flowLayout, FlowBlock, renderBarcode, borders and backgrounds."
package_version: "1.1.0"
---

# Compose blocks, borders and barcodes

flowLayout takes positioned RenderNode arrays in block-local coordinates. appendBorderNodes mutates its first argument. Reserve clear space around barcodes.

[`tsreport-core`](../lookup.md) · [Draw without a template](../../advanced/nodes.md)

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
  height: number; // Block height (pt)
  children: RenderNode[]; // Render nodes (coordinates relative to the block's top-left corner)
  keepTogether?: boolean; // true: do not split; move to the next page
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
