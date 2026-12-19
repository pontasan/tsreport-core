---
type: reference
title: "Backend paint values"
description: "Consume resolved paint geometry through drawing callbacks."
package_version: "1.0.3"
---

# Backend paint values

Consume resolved paint geometry through drawing callbacks. Preserve the shading function, stops, transform and tile extents when forwarding a paint value.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

## Type-only exports

### GradientStop

```text
interface GradientStop {
  offset: number;
  color: string;
  opacity?: number;
}
```

### LinearGradientPaint

```text
interface LinearGradientPaint {
  type: 'linear-gradient';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: GradientStop[];
  spreadMethod?: 'pad' | 'reflect' | 'repeat';
  pdfShading?: PdfAxialRadialShadingDef;
}
```

### RadialGradientPaint

```text
interface RadialGradientPaint {
  type: 'radial-gradient';
  cx: number;
  cy: number;
  r: number;
  fx?: number;
  fy?: number;
  fr?: number;
  stops: GradientStop[];
  spreadMethod?: 'pad' | 'reflect' | 'repeat';
  pdfShading?: PdfAxialRadialShadingDef;
}
```

### GradientPaint

```text
type GradientPaint = LinearGradientPaint | RadialGradientPaint;
```

### PaintValue

```text
type PaintValue = string | PdfSpecialColorDef | GradientPaint | MeshGradientPaint | TilingPatternPaint | FunctionShadingPaint;
```

## Referenced definitions (no direct import)

### MeshGradientPaint

```text
interface MeshGradientPaint {
  type: 'mesh-gradient';
  patches: MeshPatch[];
  triangles: MeshTriangle[];
  packedPatches?: {
      points: Float32Array;
      colors: Uint32Array;
  };
  packedTriangles?: {
      points: Float32Array;
      colors: Uint32Array;
  };
  /** Lattice-form mesh (PDF ShadingType 5) */
  lattice?: MeshLattice;
  pdfShading?: PdfMeshShadingDef;
}
```

### TilingPatternPaint

```text
interface TilingPatternPaint {
  type: 'tiling-pattern';
  tilingType?: 1 | 2 | 3;
  /** PDF PaintType: colored patterns own their colors; uncolored patterns take `color` at use-site. */
  paintType?: 'colored' | 'uncolored';
  /** Use-site color for uncolored tiling patterns. */
  color?: string;
  bbox: [number, number, number, number];
  xStep: number;
  yStep: number;
  matrix: [number, number, number, number, number, number];
  graphics: TileGraphic[];
}
```

### FunctionShadingPaint

```text
type FunctionShadingPaint = CalculatorFunctionShadingPaint | SampledFunctionShadingPaint;
```

### MeshPatch

```text
// Tensor-product patch in page coordinates: 4x4 control net as 32 numbers (x,y row-major p00..p33), corner colors at (u,v)=(0,0),(0,1),(1,1),(1,0).
interface MeshPatch {
  points: number[];
  colors: [string, string, string, string];
}
```

### MeshTriangle

```text
// Gouraud triangle in page coordinates (x0,y0,x1,y1,x2,y2).
interface MeshTriangle {
  points: number[];
  colors: [string, string, string];
}
```

### MeshLattice

```text
// Mesh gradient paint (PDF shading types 4/5/6/7). Lattice-form Gouraud mesh (rows x columns vertex grid).
interface MeshLattice {
  columns: number;
  points: number[];
  colors: string[];
}
```

### TileGraphic

```text
type TileGraphic = TilePathGraphic | TileImageGraphic | TileTextGraphic | TileGroupGraphic;
```

### CalculatorFunctionShadingPaint

```text
// Function-based shading paint (PDF ShadingType 1, FunctionType 4).
interface CalculatorFunctionShadingPaint {
  type: 'function-shading';
  /** [x0, x1, y0, y1] input domain */
  domain: [number, number, number, number];
  /** Domain -> page/element space mapping */
  matrix: [number, number, number, number, number, number];
  /** Optional Shading dictionary /Background color in DeviceRGB components. */
  background?: [number, number, number];
  /** Optional Shading dictionary /BBox in shading coordinate space. */
  bbox?: [number, number, number, number];
  /** Optional Shading dictionary /AntiAlias hint. */
  antiAlias?: boolean;
  /** PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip. */
  paintOperator?: 'pattern' | 'sh';
  /** PostScript calculator body: consumes x y, leaves r g b (0..1) */
  expression: string;
}
```

### SampledFunctionShadingPaint

```text
// Function-based shading paint (PDF ShadingType 1, FunctionType 0).
interface SampledFunctionShadingPaint {
  type: 'function-shading';
  /** [x0, x1, y0, y1] input domain */
  domain: [number, number, number, number];
  /** Domain -> page/element space mapping */
  matrix: [number, number, number, number, number, number];
  /** Optional Shading dictionary /Background color in DeviceRGB components. */
  background?: [number, number, number];
  /** Optional Shading dictionary /BBox in shading coordinate space. */
  bbox?: [number, number, number, number];
  /** Optional Shading dictionary /AntiAlias hint. */
  antiAlias?: boolean;
  /** PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip. */
  paintOperator?: 'pattern' | 'sh';
  /** Sampled function table. */
  sampled: SampledFunctionPaint;
}
```

### TilePathGraphic

```text
// Vector path of a tiling pattern cell (pattern space, cubic path data).
interface TilePathGraphic {
  kind: 'path';
  commands: Uint8Array;
  coords: Float32Array;
  fill?: PaintValue;
  stroke?: PaintValue;
  strokeWidth?: number;
  fillRule?: 'nonzero' | 'evenodd';
}
```

### TileImageGraphic

```text
// Raster image of a tiling pattern cell (pattern space).
interface TileImageGraphic {
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  imageId: string;
}
```

### TileTextGraphic

```text
interface TileTextGraphic {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  fontId: string;
  fontSize: number;
  color: string;
}
```

### TileGroupGraphic

```text
interface TileGroupGraphic {
  kind: 'group';
  x: number;
  y: number;
  width: number;
  height: number;
  affineTransform?: [number, number, number, number, number, number];
  clipPath?: {
      commands: Uint8Array;
      coords: Float32Array;
      fillRule?: 'nonzero' | 'evenodd';
  };
  opacity?: number;
  blendMode?: BlendMode;
  overprintFill?: boolean;
  overprintStroke?: boolean;
  overprintMode?: OverprintMode;
  renderingIntent?: RenderingIntent;
  alphaIsShape?: boolean;
  textKnockout?: boolean;
  optionalContent?: RenderOptionalContent;
  transparencyGroup?: boolean;
  isolated?: boolean;
  knockout?: boolean;
  deviceParams?: RenderDeviceParams;
  pdfForm?: PdfFormXObjectDef;
  softMask?: {
      type: 'luminosity' | 'alpha';
      colorSpace?: PdfProcessColorSpaceDef;
      isolated?: boolean;
      knockout?: boolean;
      backdrop?: [number, number, number];
      transferFunction?: 'Identity' | RenderTransferFunction;
      graphics: TileGraphic[];
  };
  graphics: TileGraphic[];
}
```

### SampledFunctionPaint

```text
interface SampledFunctionPaint {
  size: [number, number];
  bitsPerSample: 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32;
  range: [number, number, number, number, number, number];
  samples: number[];
  encode?: [number, number, number, number];
  decode?: [number, number, number, number, number, number];
}
```

## Referenced contracts

* [RenderDeviceParams, RenderTransferFunction](device.md)
* [BlendMode, OverprintMode, RenderOptionalContent, RenderingIntent](tree.md)
* [PdfAxialRadialShadingDef, PdfMeshShadingDef, PdfProcessColorSpaceDef, PdfSpecialColorDef](../template/colors.md)
* [PdfFormXObjectDef](../template/graphics.md)
