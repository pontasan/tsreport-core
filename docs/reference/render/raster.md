---
type: reference
title: "Raster operations and transparency"
description: "In-place raster operations, device transfer, stroke adjustment and transparency."
package_version: "1.1.0"
---

# Raster operations and transparency

Match backdrop, source, alpha and shape dimensions. Check channel layouts and offsets. Copy destination buffers first if the inputs must remain unchanged.

[`tsreport-core`](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

## Runtime exports

### applyDeviceRasterToRgba

```text
// Applies PDF device transfer, separation, and halftone parameters to RGBA pixels in place.
function applyDeviceRasterToRgba(data: Uint8ClampedArray, width: number, height: number, params: RenderDeviceParams, devicePixelsPerPoint?: number): void;
```

### applyDeviceRasterToComponents

```text
// Applies transfer and halftone processing to native device-component planes. Values are normalized device components in interleaved pixel order. Process RGB/Gray are additive; CMYK and named spot colorants are subtractive.
function applyDeviceRasterToComponents(data: Float64Array, width: number, height: number, colorants: string[], params: RenderDeviceParams, devicePixelsPerPoint?: number): void;
```

### validateRenderDeviceParams

```text
function validateRenderDeviceParams(params: RenderDeviceParams): void;
```

### evaluatePredefinedSpotFunction

```text
function evaluatePredefinedSpotFunction(name: string, x: number, y: number): number;
```

### PDF_PREDEFINED_SPOT_FUNCTIONS

```text
const PDF_PREDEFINED_SPOT_FUNCTIONS: readonly ["SimpleDot", "InvertedSimpleDot", "DoubleDot", "InvertedDoubleDot", "CosineDot", "Double", "InvertedDouble", "Line", "LineX", "LineY", "Round", "Ellipse", "EllipseA", "InvertedEllipseA", "EllipseB", "EllipseC", "InvertedEllipseC", "Square", "Cross", "Rhomboid", "Diamond"]
```

### flattenPdfPath

```text
// Flattens cubic segments using the PDF flatness tolerance expressed in user space. The subdivision criterion is the maximum perpendicular distance of either control point from the endpoint chord.
function flattenPdfPath(commands: Uint8Array, coords: Float32Array, tolerance: number): FlattenedPdfPath;
```

### adjustPdfStrokePath

```text
// Moves path coordinates to the device grid selected by the adjusted stroke width, then maps them back to user space. This applies the same device model to lines, curves, rectangles, and glyph-outline strokes.
function adjustPdfStrokePath(coords: Float32Array, lineWidth: number, matrix: PdfDeviceMatrix): Float32Array;
```

### adjustPdfStrokeWidth

```text
// Quantizes a stroke width to the nearest representable device-pixel width. Widths below half a pixel and PDF hairlines are rendered as one pixel.
function adjustPdfStrokeWidth(lineWidth: number, matrix: PdfDeviceMatrix): number;
```

### compositePdfTransparencyObject

```text
// Composite one PDF transparency object into an RGBA group accumulator.
function compositePdfTransparencyObject(accumulator: Uint8ClampedArray, initialBackdrop: Uint8ClampedArray, source: Uint8ClampedArray, groupAlpha: Uint8ClampedArray, groupShape: Uint8ClampedArray, shape: Uint8ClampedArray, knockout: boolean, blendMode: BlendMode): void;
```

### extractPdfTransparencyGroup

```text
// Remove a non-isolated group's initial backdrop before it is painted back.
function extractPdfTransparencyGroup(accumulated: Uint8ClampedArray, initialBackdrop: Uint8ClampedArray, groupAlpha: Uint8ClampedArray, isolated: boolean): void;
```

### compositePdfPixel

```text
function compositePdfPixel(backdrop: Uint8ClampedArray, backdropOffset: number, source: Uint8ClampedArray, sourceOffset: number, mode: BlendMode): [number, number, number, number];
```

### blendPdfColor

```text
function blendPdfColor(backdrop: [number, number, number], source: [number, number, number], mode: BlendMode): [number, number, number];
```

## Type-only exports

### PdfPredefinedSpotFunction

```text
type PdfPredefinedSpotFunction = typeof PDF_PREDEFINED_SPOT_FUNCTIONS[number];
```

### FlattenedPdfPath

```text
// A path whose cubic curves have been reduced to device-tolerance line segments.
interface FlattenedPdfPath {
  commands: Uint8Array;
  coords: Float32Array;
}
```

### PdfDeviceMatrix

```text
interface PdfDeviceMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}
```

## Referenced contracts

* [RenderDeviceParams](device.md)
* [BlendMode](tree.md)
