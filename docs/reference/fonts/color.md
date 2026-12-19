---
type: reference
title: "Color glyph paint trees"
description: "Inspect the glyph paint tree and clip box."
package_version: "1.0.3"
---

# Color glyph paint trees

Inspect the glyph paint tree and clip box. Resolve palette entries against the selected palette. Recurse by paint kind and preserve nested transforms, opacity and composition order.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

## Type-only exports

### PaintNode

```text
type PaintNode = PaintColrLayers | PaintSolid | PaintLinearGradient | PaintRadialGradient | PaintSweepGradient | PaintGlyph | PaintColrGlyph | PaintTransform | PaintTranslate | PaintScale | PaintScaleAroundCenter | PaintScaleUniform | PaintScaleUniformAroundCenter | PaintRotate | PaintRotateAroundCenter | PaintSkew | PaintSkewAroundCenter | PaintComposite;
```

### ColorLine

```text
interface ColorLine {
  extend: ExtendMode;
  stops: ColorStop[];
}
```

### ColorStop

```text
interface ColorStop {
  stopOffset: number;
  paletteIndex: number;
  alpha: number;
  varIndexBase?: number;
}
```

### ClipBox

```text
interface ClipBox {
  format: 1 | 2;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  varIndexBase?: number;
}
```

### Affine2x3

```text
interface Affine2x3 {
  xx: number;
  yx: number;
  xy: number;
  yy: number;
  dx: number;
  dy: number;
}
```

### CompositeMode

```text
const enum CompositeMode {
  CLEAR = 0,
  SRC = 1,
  DEST = 2,
  SRC_OVER = 3,
  DEST_OVER = 4,
  SRC_IN = 5,
  DEST_IN = 6,
  SRC_OUT = 7,
  DEST_OUT = 8,
  SRC_ATOP = 9,
  DEST_ATOP = 10,
  XOR = 11,
  PLUS = 12,
  SCREEN = 13,
  OVERLAY = 14,
  DARKEN = 15,
  LIGHTEN = 16,
  COLOR_DODGE = 17,
  COLOR_BURN = 18,
  HARD_LIGHT = 19,
  SOFT_LIGHT = 20,
  DIFFERENCE = 21,
  EXCLUSION = 22,
  MULTIPLY = 23,
  HUE = 24,
  SATURATION = 25,
  COLOR = 26,
  LUMINOSITY = 27
}
```

### ExtendMode

```text
const enum ExtendMode {
  PAD = 0,
  REPEAT = 1,
  REFLECT = 2
}
```

## Referenced definitions (no direct import)

### ColorLayer

```text
interface ColorLayer {
  glyphId: number;
  paletteIndex: number;
}
```

### PaintColrLayers

```text
interface PaintColrLayers {
  type: 'ColrLayers';
  format: 1;
  layers: PaintNode[];
}
```

### PaintSolid

```text
interface PaintSolid {
  type: 'Solid';
  format: 2 | 3;
  paletteIndex: number;
  alpha: number;
  varIndexBase?: number;
}
```

### PaintLinearGradient

```text
interface PaintLinearGradient {
  type: 'LinearGradient';
  format: 4 | 5;
  colorLine: ColorLine;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  varIndexBase?: number;
}
```

### PaintRadialGradient

```text
interface PaintRadialGradient {
  type: 'RadialGradient';
  format: 6 | 7;
  colorLine: ColorLine;
  x0: number;
  y0: number;
  r0: number;
  x1: number;
  y1: number;
  r1: number;
  varIndexBase?: number;
}
```

### PaintSweepGradient

```text
interface PaintSweepGradient {
  type: 'SweepGradient';
  format: 8 | 9;
  colorLine: ColorLine;
  centerX: number;
  centerY: number;
  startAngle: number;
  endAngle: number;
  varIndexBase?: number;
}
```

### PaintGlyph

```text
interface PaintGlyph {
  type: 'Glyph';
  format: 10;
  paint: PaintNode;
  glyphId: number;
}
```

### PaintColrGlyph

```text
interface PaintColrGlyph {
  type: 'ColrGlyph';
  format: 11;
  glyphId: number;
}
```

### PaintTransform

```text
interface PaintTransform {
  type: 'Transform';
  format: 12 | 13;
  paint: PaintNode;
  transform: Affine2x3;
  varIndexBase?: number;
}
```

### PaintTranslate

```text
interface PaintTranslate {
  type: 'Translate';
  format: 14 | 15;
  paint: PaintNode;
  dx: number;
  dy: number;
  varIndexBase?: number;
}
```

### PaintScale

```text
interface PaintScale {
  type: 'Scale';
  format: 16 | 17;
  paint: PaintNode;
  scaleX: number;
  scaleY: number;
  varIndexBase?: number;
}
```

### PaintScaleAroundCenter

```text
interface PaintScaleAroundCenter {
  type: 'ScaleAroundCenter';
  format: 18 | 19;
  paint: PaintNode;
  scaleX: number;
  scaleY: number;
  centerX: number;
  centerY: number;
  varIndexBase?: number;
}
```

### PaintScaleUniform

```text
interface PaintScaleUniform {
  type: 'ScaleUniform';
  format: 20 | 21;
  paint: PaintNode;
  scale: number;
  varIndexBase?: number;
}
```

### PaintScaleUniformAroundCenter

```text
interface PaintScaleUniformAroundCenter {
  type: 'ScaleUniformAroundCenter';
  format: 22 | 23;
  paint: PaintNode;
  scale: number;
  centerX: number;
  centerY: number;
  varIndexBase?: number;
}
```

### PaintRotate

```text
interface PaintRotate {
  type: 'Rotate';
  format: 24 | 25;
  paint: PaintNode;
  angle: number;
  varIndexBase?: number;
}
```

### PaintRotateAroundCenter

```text
interface PaintRotateAroundCenter {
  type: 'RotateAroundCenter';
  format: 26 | 27;
  paint: PaintNode;
  angle: number;
  centerX: number;
  centerY: number;
  varIndexBase?: number;
}
```

### PaintSkew

```text
interface PaintSkew {
  type: 'Skew';
  format: 28 | 29;
  paint: PaintNode;
  xSkewAngle: number;
  ySkewAngle: number;
  varIndexBase?: number;
}
```

### PaintSkewAroundCenter

```text
interface PaintSkewAroundCenter {
  type: 'SkewAroundCenter';
  format: 30 | 31;
  paint: PaintNode;
  xSkewAngle: number;
  ySkewAngle: number;
  centerX: number;
  centerY: number;
  varIndexBase?: number;
}
```

### PaintComposite

```text
interface PaintComposite {
  type: 'Composite';
  format: 32;
  source: PaintNode;
  compositeMode: CompositeMode;
  backdrop: PaintNode;
}
```
