---
type: reference
title: "Backend paint values"
description: "PaintValue, gradient stops, mesh, shading and tiling paint variants."
package_version: "1.1.0"
---

# Backend paint values

Backend callbacks receive resolved geometry. Preserve shading functions, stops, transforms and tile extents when forwarding paint.

[`tsreport-core`](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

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

### MeshGradientPaint (local to PaintValue)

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
  lattice?: MeshLattice; // Lattice-form mesh (PDF ShadingType 5)
  pdfShading?: PdfMeshShadingDef;
}
```

### TilingPatternPaint (local to PaintValue)

```text
interface TilingPatternPaint {
  type: 'tiling-pattern';
  tilingType?: 1 | 2 | 3;
  paintType?: 'colored' | 'uncolored'; // PDF PaintType: colored patterns own their colors; uncolored patterns take `color` at use-site.
  color?: string; // Use-site color for uncolored tiling patterns.
  bbox: [number, number, number, number];
  xStep: number;
  yStep: number;
  matrix: [number, number, number, number, number, number];
  graphics: TileGraphic[];
}
```

### FunctionShadingPaint (local to PaintValue)

```text
type FunctionShadingPaint = CalculatorFunctionShadingPaint | SampledFunctionShadingPaint;
```

### MeshPatch (local to MeshGradientPaint)

```text
// Tensor-product patch in page coordinates: 4x4 control net as 32 numbers (x,y row-major p00..p33), corner colors at (u,v)=(0,0),(0,1),(1,1),(1,0).
interface MeshPatch {
  points: number[];
  colors: [string, string, string, string];
}
```

### MeshTriangle (local to MeshGradientPaint)

```text
// Gouraud triangle in page coordinates (x0,y0,x1,y1,x2,y2).
interface MeshTriangle {
  points: number[];
  colors: [string, string, string];
}
```

### MeshLattice (local to MeshGradientPaint)

```text
// Mesh gradient paint (PDF shading types 4/5/6/7). Lattice-form Gouraud mesh (rows x columns vertex grid).
interface MeshLattice {
  columns: number;
  points: number[];
  colors: string[];
}
```

### TileGraphic (local to TilingPatternPaint)

```text
type TileGraphic = TilePathGraphic | TileImageGraphic | TileTextGraphic | TileGroupGraphic;
```

### CalculatorFunctionShadingPaint (local to FunctionShadingPaint)

```text
// Function-based shading paint (PDF ShadingType 1, FunctionType 4).
interface CalculatorFunctionShadingPaint {
  type: 'function-shading';
  domain: [number, number, number, number]; // [x0, x1, y0, y1] input domain
  matrix: [number, number, number, number, number, number]; // Domain -> page/element space mapping
  background?: [number, number, number]; // Optional Shading dictionary /Background color in DeviceRGB components.
  bbox?: [number, number, number, number]; // Optional Shading dictionary /BBox in shading coordinate space.
  antiAlias?: boolean; // Optional Shading dictionary /AntiAlias hint.
  paintOperator?: 'pattern' | 'sh'; // PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip.
  expression: string; // PostScript calculator body: consumes x y, leaves r g b (0..1)
}
```

### SampledFunctionShadingPaint (local to FunctionShadingPaint)

```text
// Function-based shading paint (PDF ShadingType 1, FunctionType 0).
interface SampledFunctionShadingPaint {
  type: 'function-shading';
  domain: [number, number, number, number]; // [x0, x1, y0, y1] input domain
  matrix: [number, number, number, number, number, number]; // Domain -> page/element space mapping
  background?: [number, number, number]; // Optional Shading dictionary /Background color in DeviceRGB components.
  bbox?: [number, number, number, number]; // Optional Shading dictionary /BBox in shading coordinate space.
  antiAlias?: boolean; // Optional Shading dictionary /AntiAlias hint.
  paintOperator?: 'pattern' | 'sh'; // PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip.
  sampled: SampledFunctionPaint; // Sampled function table.
}
```

### TilePathGraphic (local to TileGraphic)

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

### TileImageGraphic (local to TileGraphic)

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

### TileTextGraphic (local to TileGraphic)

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

### TileGroupGraphic (local to TileGraphic)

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

### SampledFunctionPaint (local to SampledFunctionShadingPaint)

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
