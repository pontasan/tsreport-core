---
type: reference
title: "Gradient, mesh and pattern fills"
description: "Use the discriminated FillDef branch required by the element."
package_version: "1.0.1"
---

# Gradient, mesh and pattern fills

Use the discriminated FillDef branch required by the element. Keep path coordinates and tiling transforms in the same coordinate system. Preserve original shading data during PDF round trips.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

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
  /** x0,y0,x1,y1,x2,y2 */
  points: number[];
  colors: [string, string, string];
}
```

### MeshLatticeDef

```text
// Mesh gradient fill (PDF shading types 4/5/6/7). Patches and triangles may both be present; they paint in array order. Lattice-form Gouraud mesh (rows x columns vertex grid).
interface MeshLatticeDef {
  /** Vertices per row (>= 2); rows = points.length / 2 / columns */
  columns: number;
  /** Vertex coordinates row by row: [x0,y0, x1,y1, ...] (element-local pt) */
  points: number[];
  /** One #RRGGBB color per vertex, same order as points */
  colors: string[];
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
  /** Lattice-form mesh (PDF ShadingType 5 equivalent) */
  lattice?: MeshLatticeDef;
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
  /** Translation of the path data within the cell (pattern space) */
  x?: number;
  y?: number;
  /** SVG path data (M/L/C/Z) */
  d: string;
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
  /** Image resource id (same resolution as image elements) */
  source: string;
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
  /** PDF PaintType: colored patterns own their colors; uncolored patterns take `color` at use-site. */
  paintType?: 'colored' | 'uncolored';
  /** Use-site color for uncolored tiling patterns. */
  color?: string;
  bbox: [number, number, number, number];
  xStep: number;
  yStep: number;
  matrix?: [number, number, number, number, number, number];
  graphics: TileGraphicDef[];
}
```

## Referenced definitions (no direct import)

### CalculatorFunctionShadingDef

```text
interface CalculatorFunctionShadingDef {
  type: 'functionShading';
  /** [x0, x1, y0, y1] input domain */
  domain: [number, number, number, number];
  /** Domain -> element-local pt mapping (default identity) */
  matrix?: [number, number, number, number, number, number];
  /** Optional Shading dictionary /Background color in DeviceRGB components. */
  background?: [number, number, number];
  /** Optional Shading dictionary /BBox in shading coordinate space. */
  bbox?: [number, number, number, number];
  /** Optional Shading dictionary /AntiAlias hint. */
  antiAlias?: boolean;
  /** PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip. */
  paintOperator?: 'pattern' | 'sh';
  /** PostScript calculator body (FunctionType 4), e.g. '{ 2 copy add 2 div }' — takes x y, leaves r g b */
  expression: string;
}
```

### SampledFunctionShadingDef

```text
interface SampledFunctionShadingDef {
  type: 'functionShading';
  /** [x0, x1, y0, y1] input domain */
  domain: [number, number, number, number];
  /** Domain -> element-local pt mapping (default identity) */
  matrix?: [number, number, number, number, number, number];
  /** Optional Shading dictionary /Background color in DeviceRGB components. */
  background?: [number, number, number];
  /** Optional Shading dictionary /BBox in shading coordinate space. */
  bbox?: [number, number, number, number];
  /** Optional Shading dictionary /AntiAlias hint. */
  antiAlias?: boolean;
  /** PDF painting operator: PatternType 2 by default, or direct `sh` under the current clip. */
  paintOperator?: 'pattern' | 'sh';
  /** Sampled FunctionType 0 data. */
  sampled: SampledFunctionDef;
}
```

### TileGroupDef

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
  /** Interpret alpha constants and soft masks as shape values (PDF /AIS). */
  alphaIsShape?: boolean;
  /** Text knockout state inherited by text in this group (PDF /TK). */
  textKnockout?: boolean;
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
