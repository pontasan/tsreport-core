---
type: reference
title: "SVG parsing, paths and source vectors"
description: "parseSvg, parseSvgPath, renderSvg and PDF source vectors."
package_version: "1.1.0"
---

# SVG parsing, paths and source vectors

Use parseSvg for markup, parseSvgPath for path data and renderSvg inside an open backend page. Keep commands paired with coordinates. Materialize shared PDF vectors before editing.

[`tsreport-core`](../lookup.md) · [Lines, shapes, frames and SVG](../../elements/graphics.md)

## Runtime exports

### parseSvg

```text
// Parses SVG into an SvgDocument
function parseSvg(input: string | Uint8Array): SvgDocument;
```

### parseSvgPath

```text
// Parses an SVG path d attribute string into a PathCommand sequence
function parseSvgPath(d: string): SvgPathData;
```

### buildSvgPathD

```text
// Serialize a command/coordinate path (0=MoveTo,1=LineTo,2=CubicTo,3=Close) to SVG path data.
function buildSvgPathD(commands: Uint8Array, coords: Float32Array): string;
```

### materializePdfSourceVector

```text
// Expands shared PDF-source definitions into one ordinary local path.
function materializePdfSourceVector(source: PdfSourceVectorDef): MaterializedPdfSourceVector;
```

### materializePdfSourceVectorPath

```text
// Materializes an immutable source-backed path for explicit editor unlock.
function materializePdfSourceVectorPath(path: PathDef): PathDef;
```

### renderSvg

```text
// SVG area rendering.
function renderSvg(doc: SvgDocument, backend: RenderBackend, x: number, y: number, width: number, height: number, options?: SvgRenderOptions): void;
```

### renderSvgGlyph

```text
function renderSvgGlyph(doc: SvgDocument, backend: RenderBackend, glyphId: number, originX: number, originY: number, scale: number, unitsPerEm: number, options?: SvgRenderOptions & {
  foregroundColor?: string;
  paletteFont?: Font;
}): void;
```

## Type-only exports

### SvgPathData

```text
interface SvgPathData {
  commands: Uint8Array;
  coords: Float32Array;
}
```

### MaterializedPdfSourceVector

```text
interface MaterializedPdfSourceVector {
  commands: Uint8Array;
  coords: Float32Array;
  d: string;
}
```

### SvgDocument

```text
interface SvgDocument {
  rootId?: string;
  width: number;
  height: number;
  hasExplicitWidth: boolean;
  hasExplicitHeight: boolean;
  widthPercentage?: number;
  heightPercentage?: number;
  viewBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  hasExplicitViewBox: boolean; // Whether the root <svg> element carried an explicit viewBox attribute
  preserveAspectRatio: string;
  rootStyle: SvgStyle;
  children: SvgNode[];
  defs: SvgDefs;
}
```

### SvgNode

```text
type SvgNode = SvgGroup | SvgPath | SvgRect | SvgCircle | SvgEllipse | SvgLine | SvgPolyline | SvgPolygon | SvgText | SvgImage;
```

### SvgDefs

```text
interface SvgDefs {
  gradients: Map<string, SvgGradient>;
  clipPaths: Map<string, SvgClipPath>;
  patterns: Map<string, SvgPattern>;
  masks: Map<string, SvgMask>;
  markers: Map<string, SvgMarker>;
  filters: Map<string, SvgFilter>;
  references: Map<string, SvgNode>; // Parsed graphical elements addressable through fragment references.
}
```

### SvgStyle

```text
interface SvgStyle {
  color?: SvgColor;
  fill?: SvgPaint;
  stroke?: SvgPaint;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
  vectorEffect?: 'none' | 'non-scaling-stroke';
  opacity?: number;
  fillRule?: 'nonzero' | 'evenodd';
  clipRule?: 'nonzero' | 'evenodd';
  markerStart?: string;
  markerMid?: string;
  markerEnd?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  fontStyle?: string;
  textAnchor?: 'start' | 'middle' | 'end';
  letterSpacing?: number;
  display?: string;
  visibility?: string;
  enableBackground?: string;
  overflow?: string;
}
```

### SvgPaint

```text
interface SvgPaint {
  type: 'none' | 'color' | 'url' | 'currentColor';
  color?: SvgColor;
  opacity?: number;
  url?: string;
  fallbackCurrentColor?: boolean;
  paletteIndex?: number;
}
```

### SvgColor

```text
interface SvgColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}
```

### SvgMatrix

```text
type SvgMatrix = [number, number, number, number, number, number];
```

### SvgGradient

```text
type SvgGradient = SvgLinearGradient | SvgRadialGradient;
```

### SvgLinearGradient

```text
interface SvgLinearGradient {
  type: 'linearGradient';
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: SvgGradientStop[];
  gradientUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  gradientTransform?: SvgMatrix;
  spreadMethod: 'pad' | 'reflect' | 'repeat';
  href?: string;
}
```

### SvgRadialGradient

```text
interface SvgRadialGradient {
  type: 'radialGradient';
  id: string;
  cx: number;
  cy: number;
  r: number;
  fx: number;
  fy: number;
  stops: SvgGradientStop[];
  gradientUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  gradientTransform?: SvgMatrix;
  spreadMethod: 'pad' | 'reflect' | 'repeat';
  href?: string;
}
```

### SvgGradientStop

```text
interface SvgGradientStop {
  offset: number;
  color: SvgColor;
  opacity: number;
  paletteIndex?: number;
}
```

### SvgClipPath

```text
interface SvgClipPath {
  id: string;
  children: SvgNode[];
  clipPathUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  clipRule?: 'nonzero' | 'evenodd';
}
```

### SvgGroup

```text
interface SvgGroup extends SvgNodeBase {
  type: 'g';
  children: SvgNode[];
}
```

### SvgPath

```text
interface SvgPath extends SvgNodeBase {
  type: 'path';
  d?: string;
  commands: Uint8Array; // Path commands: 0=MoveTo, 1=LineTo, 2=CubicTo, 3=Close
  coords: Float32Array;
}
```

### SvgRect

```text
interface SvgRect extends SvgNodeBase {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  ry: number;
}
```

### SvgCircle

```text
interface SvgCircle extends SvgNodeBase {
  type: 'circle';
  cx: number;
  cy: number;
  r: number;
}
```

### SvgEllipse

```text
interface SvgEllipse extends SvgNodeBase {
  type: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
```

### SvgLine

```text
interface SvgLine extends SvgNodeBase {
  type: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
```

### SvgPolyline

```text
interface SvgPolyline extends SvgNodeBase {
  type: 'polyline';
  points: Float32Array;
}
```

### SvgPolygon

```text
interface SvgPolygon extends SvgNodeBase {
  type: 'polygon';
  points: Float32Array;
}
```

### SvgText

```text
interface SvgText extends SvgNodeBase {
  type: 'text';
  x: number;
  y: number;
  content: string;
}
```

### SvgImage

```text
interface SvgImage extends SvgNodeBase {
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  href: string;
  preserveAspectRatio?: string;
}
```

## Referenced definitions (no direct import)

### SvgRenderOptions (local to renderSvg)

```text
interface SvgRenderOptions {
  imageResources?: ReadonlyMap<string, SvgImageResource>;
}
```

### SvgPattern (local to SvgDefs)

```text
interface SvgPattern {
  id: string;
  children: SvgNode[];
  x: number;
  y: number;
  width: number;
  height: number;
  patternUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  patternContentUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  patternTransform?: SvgMatrix;
  viewBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  preserveAspectRatio?: string;
  href?: string;
}
```

### SvgMask (local to SvgDefs)

```text
interface SvgMask {
  id: string;
  children: SvgNode[];
  x: number;
  y: number;
  width: number;
  height: number;
  maskUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  maskContentUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  maskType: 'luminance' | 'alpha';
}
```

### SvgMarker (local to SvgDefs)

```text
interface SvgMarker {
  id: string;
  children: SvgNode[];
  markerWidth: number;
  markerHeight: number;
  refX: number;
  refY: number;
  orient: 'auto' | 'auto-start-reverse' | number;
  markerUnits: 'strokeWidth' | 'userSpaceOnUse';
  viewBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  preserveAspectRatio?: string;
  overflow: 'hidden' | 'visible';
}
```

### SvgFilter (local to SvgDefs)

```text
type SvgFilter = SvgDropShadowFilter | SvgFilterGraph;
```

### SvgNodeBase (local to SvgGroup)

```text
interface SvgNodeBase {
  id?: string; // Element id attribute (OT-SVG glyph selection uses id="glyph{gid}")
  style: SvgStyle;
  transform?: SvgMatrix;
  clipPathId?: string;
  maskId?: string;
  filterId?: string;
  viewportClip?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}
```

### SvgImageResource (local to SvgRenderOptions)

```text
interface SvgImageResource {
  data: Uint8Array;
  mimeType: string;
}
```

### SvgDropShadowFilter (local to SvgFilter)

```text
interface SvgDropShadowFilter {
  type: 'drop-shadow';
  id: string;
  filterUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  primitiveUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  x: number;
  y: number;
  width: number;
  height: number;
  includeSourceGraphic: boolean;
  dx: number;
  dy: number;
  stdDeviation: number;
  stdDeviationX?: number;
  stdDeviationY?: number;
  opacity: number;
  color?: SvgColor;
  blendMode: 'normal' | 'multiply' | 'screen' | 'darken' | 'lighten';
}
```

### SvgFilterGraph (local to SvgFilter)

```text
interface SvgFilterGraph {
  type: 'graph';
  id: string;
  filterUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  primitiveUnits: 'userSpaceOnUse' | 'objectBoundingBox';
  x: number;
  y: number;
  width: number;
  height: number;
  attributes: Record<string, string>;
  primitives: SvgFilterPrimitive[];
}
```

### SvgFilterPrimitive (local to SvgFilterGraph)

```text
interface SvgFilterPrimitive {
  type: string;
  attributes: Record<string, string>;
  children: SvgFilterPrimitive[];
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [RenderBackend](../render/backend.md)
* [PathDef, PdfSourceVectorDef](../template/graphics.md)
