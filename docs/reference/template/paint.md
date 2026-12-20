---
type: reference
title: "Gradient, mesh and pattern fills"
description: "FillDef, gradient, mesh, pattern and shading definitions."
package_version: "1.1.0"
---

# Gradient, mesh and pattern fills

Choose a FillDef branch supported by the element. Keep path coordinates and tile transforms in the same space. Preserve original shading data for PDF round trips.

[`tsreport-core`](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

## Type-only exports

### GradientStopDef

```text
interface GradientStopDef {
  offset: number;
  color: string;
  opacity?: number;
}
```

### LinearGradientDef

```text
interface LinearGradientDef {
  type: 'linearGradient';
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  stops: GradientStopDef[];
  spreadMethod?: 'pad' | 'reflect' | 'repeat';
  pdfShading?: PdfAxialRadialShadingDef;
}
```

### RadialGradientDef

```text
interface RadialGradientDef {
  type: 'radialGradient';
  cx?: number;
  cy?: number;
  r?: number;
  fx?: number;
  fy?: number;
  fr?: number;
  stops: GradientStopDef[];
  spreadMethod?: 'pad' | 'reflect' | 'repeat';
  pdfShading?: PdfAxialRadialShadingDef;
}
```

### GradientDef

```text
type GradientDef = LinearGradientDef | RadialGradientDef;
```

### FillDef

```text
type FillDef = string | PdfSpecialColorDef | GradientDef | MeshGradientDef | TilingPatternDef | FunctionShadingDef;
```

### MeshPatchDef

```text
interface MeshPatchDef {
  points: number[];
  colors: [string, string, string, string];
}
```

### MeshTriangleDef

```text
// Gouraud-shaded triangle of a mesh gradient (element-local pt).
interface MeshTriangleDef {
  points: number[]; // x0,y0,x1,y1,x2,y2
  colors: [string, string, string];
}
```

### MeshLatticeDef

```text
// Mesh gradient fill (PDF shading types 4/5/6/7). Patches and triangles may both be present; they paint in array order. Lattice-form Gouraud mesh (rows x columns vertex grid).
interface MeshLatticeDef {
  columns: number; // Vertices per row (>= 2); rows = points.length / 2 / columns
  points: number[]; // Vertex coordinates row by row: [x0,y0, x1,y1, ...] (element-local pt)
  colors: string[]; // One #RRGGBB color per vertex, same order as points
}
```

### MeshGradientDef

```text
interface MeshGradientDef {
  type: 'meshGradient';
  patches?: MeshPatchDef[];
  triangles?: MeshTriangleDef[];
  /** Compact display representation used when native PDF mesh data is retained. */
  packedPatches?: {
    points: Float32Array;
    colors: Uint32Array;
  };
  /** Compact Gouraud representation used when native PDF mesh data is retained. */
  packedTriangles?: {
    points: Float32Array;
    colors: Uint32Array;
  };
  lattice?: MeshLatticeDef; // Lattice-form mesh (PDF ShadingType 5 equivalent)
  pdfShading?: PdfMeshShadingDef;
}
```

### FunctionShadingDef

```text
// Function-based shading (PDF ShadingType 1): a function maps (x, y) in the domain to RGB. Calculator functions output as FunctionType 4; sampled functions output as FunctionType 0.
type FunctionShadingDef = CalculatorFunctionShadingDef | SampledFunctionShadingDef;
```

### TilePathDef

```text
// Vector path inside a tiling pattern cell (pattern space).
interface TilePathDef {
  kind: 'path';
  x?: number; // Translation of the path data within the cell (pattern space)
  y?: number;
  d: string; // SVG path data (M/L/C/Z)
  fill?: FillDef;
  stroke?: FillDef;
  strokeWidth?: number;
  fillRule?: 'nonzero' | 'evenodd';
}
```

### TileImageDef

```text
// Raster image inside a tiling pattern cell (pattern space).
interface TileImageDef {
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  source: string; // Image resource id (same resolution as image elements)
}
```

### TileTextDef

```text
// Text painted inside a tiling pattern cell.
interface TileTextDef {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
}
```

### TileGraphicDef

```text
type TileGraphicDef = TilePathDef | TileImageDef | TileTextDef | TileGroupDef;
```

### TilingPatternDef

```text
interface TilingPatternDef {
  type: 'tilingPattern';
  tilingType?: 1 | 2 | 3;
  paintType?: 'colored' | 'uncolored'; // PDF PaintType: colored patterns own their colors; uncolored patterns take `color` at use-site.
  color?: string; // Use-site color for uncolored tiling patterns.
  bbox: [number, number, number, number];
  xStep: number;
  yStep: number;
  matrix?: [number, number, number, number, number, number];
  graphics: TileGraphicDef[];
}
```

## Referenced definitions (no direct import)

### CalculatorFunctionShadingDef (local to FunctionShadingDef)

```text
interface CalculatorFunctionShadingDef {
  type: 'functionShading';
  domain: [number, number, number, number]; // [x0, x1, y0, y1] input domain
  matrix?: [number, number, number, number, number, number]; // Domain -> element-local pt mapping (default identity)
  background?: [number, number, number]; // Optional Shading dictionary /Background color in DeviceRGB components.
  bbox?: [number, number, number, number]; // Optional Shading dictionary /BBox in shading coordinate space.
  antiAlias?: boolean; // Optional Shading dictionary /AntiAlias hint.
  paintOperator?: 'pattern' | 'sh'; // PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip.
  expression: string; // PostScript calculator body (FunctionType 4), e.g. '{ 2 copy add 2 div }' — takes x y, leaves r g b
}
```

### SampledFunctionShadingDef (local to FunctionShadingDef)

```text
interface SampledFunctionShadingDef {
  type: 'functionShading';
  domain: [number, number, number, number]; // [x0, x1, y0, y1] input domain
  matrix?: [number, number, number, number, number, number]; // Domain -> element-local pt mapping (default identity)
  background?: [number, number, number]; // Optional Shading dictionary /Background color in DeviceRGB components.
  bbox?: [number, number, number, number]; // Optional Shading dictionary /BBox in shading coordinate space.
  antiAlias?: boolean; // Optional Shading dictionary /AntiAlias hint.
  paintOperator?: 'pattern' | 'sh'; // PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip.
  sampled: SampledFunctionDef; // Sampled FunctionType 0 data.
}
```

### TileGroupDef (local to TileGraphicDef)

```text
interface TileGroupDef {
  kind: 'group';
  x: number;
  y: number;
  width: number;
  height: number;
  affineTransform?: [number, number, number, number, number, number];
  clipPath?: {
    d: string;
    fillRule?: 'nonzero' | 'evenodd';
  };
  opacity?: number;
  blendMode?: BlendModeDef;
  overprintFill?: boolean;
  overprintStroke?: boolean;
  overprintMode?: OverprintModeDef;
  renderingIntent?: RenderingIntentDef;
  alphaIsShape?: boolean; // Interpret alpha constants and soft masks as shape values (PDF /AIS).
  textKnockout?: boolean; // Text knockout state inherited by text in this group (PDF /TK).
  optionalContent?: OptionalContentDef;
  transparencyGroup?: boolean;
  isolated?: boolean;
  knockout?: boolean;
  deviceParams?: DeviceParamsDef;
  pdfForm?: PdfFormXObjectDef;
  softMask?: {
    type: 'luminosity' | 'alpha';
    colorSpace?: PdfProcessColorSpaceDef;
    isolated?: boolean;
    knockout?: boolean;
    backdrop?: [number, number, number];
    transferFunction?: 'Identity' | TransferFunctionDef;
    graphics: TileGraphicDef[];
  };
  graphics: TileGraphicDef[];
}
```

## Referenced contracts

* [PdfAxialRadialShadingDef, PdfMeshShadingDef, PdfProcessColorSpaceDef, PdfSpecialColorDef](colors.md)
* [BlendModeDef, DeviceParamsDef, OverprintModeDef, RenderingIntentDef, SampledFunctionDef, TransferFunctionDef](device.md)
* [PdfFormXObjectDef](graphics.md)
* [OptionalContentDef](layers.md)
