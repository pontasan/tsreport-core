---
type: reference
title: "Shapes, frames, images and imported vectors"
description: "ImageDef, FrameDef, paths, masks and imported PDF vectors."
package_version: "1.4.0"
---

# Shapes, frames, images and imported vectors

Use local geometry and preserve transforms and image IDs when moving elements. ImageDef.lazy defers lookup until image or page content access. For source streams and native paints see [PDF import](../../output/import.md).

[`tsreport-core`](../lookup.md) · [Lines, shapes, frames and SVG](../../elements/graphics.md)

## Type-only exports

### LineDef

```text
interface LineDef extends ElementBase {
  type: 'line';
  lineWidth?: number; // Line width (pt)
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  lineColor?: string;
}
```

### RectangleDef

Omitted fill and stroke inherit the style background and foreground. Use null to disable either paint explicitly. This controls the shape itself, independently of the opaque element background. Ellipses and paths have no inherited paint when omitted. For all three shapes an empty string is the legacy spelling of no paint. A zero stroke width or zero opacity does not remove the paint declaration.

```text
interface RectangleDef extends ElementBase {
  type: 'rectangle';
  radius?: number; // Corner radius in pt.
  /** Per-corner radius in pt. */
  cornerRadii?: {
    topLeft?: number;
    topRight?: number;
    bottomRight?: number;
    bottomLeft?: number;
  };
  fill?: FillDef | null;
  stroke?: string | null;
  strokeWidth?: number; // Stroke width (pt)
}
```

### EllipseDef

```text
interface EllipseDef extends ElementBase {
  type: 'ellipse';
  fill?: FillDef | null;
  stroke?: string | null;
  strokeWidth?: number; // Stroke width (pt)
}
```

### PathDef

```text
interface PathDef extends ElementBase {
  type: 'path';
  d: string;
  /** Compact shared vector definitions retained from an immutable PDF paint run. */
  pdfSourceVector?: PdfSourceVectorDef;
  /** Decoded field and physical type size of an imported text outline. */
  compositionText?: {
    value: string;
    size: number;
  };
  /** Maps path coordinates into element-local coordinates before painting. */
  affineTransform?: [number, number, number, number, number, number];
  viewBox?: [number, number, number, number];
  fill?: FillDef | null;
  fillRule?: 'nonzero' | 'evenodd';
  fillOpacity?: number;
  stroke?: FillDef | null;
  strokeWidth?: number;
  strokeOpacity?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
}
```

### PdfSourceVectorDef

```text
// Immutable source-backed vector run. Definitions are stored once and placed by affine instances; editors materialize them into ordinary paths only on an explicit unlock operation.
interface PdfSourceVectorDef {
  sourcePath?: string; // Local outline that was used to bind an imported text run.
  textRun?: PdfSourceTextRunDef;
  definitions: PdfSourceVectorDefinitionDef[];
  instances: PdfSourceVectorInstanceDef[];
}
```

### PdfSourceVectorDefinitionDef

```text
// One reusable vector definition in the coordinate space of its source program.
interface PdfSourceVectorDefinitionDef {
  commands: number[];
  coords: number[];
}
```

### PdfSourceVectorInstanceDef

```text
// One placement of a reusable source vector definition.
interface PdfSourceVectorInstanceDef {
  definitionIndex: number;
  matrix: [number, number, number, number, number, number];
}
```

### ImageDef

```text
interface ImageDef extends ElementBase {
  pdfCmykJpeg?: PdfCmykJpegDef;
  pdfSourceImage?: PdfSourceImageDef;
  type: 'image';
  source?: string;
  sourceExpression?: Expression;
  sourceRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  scaleMode?: 'clip' | 'fillFrame' | 'retainShape' | 'cover' | 'realSize';
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  onError?: 'error' | 'blank' | 'icon';
  lazy?: boolean;
  rotation?: 0 | 90 | 180 | 270;
  affineTransform?: [number, number, number, number, number, number]; // Unit-square image affine matrix in renderer coordinates
  opacity?: number;
  interpolate?: boolean; // PDF image /Interpolate sampling preference.
  alternates?: PdfImageAlternateDef[]; // PDF alternate image variants.
  opi?: PdfOpiMetadataDef; // Open Prepress Interface 1.3/2.0 proxy metadata.
  measure?: PdfMeasurement; // Image XObject /Measure dictionary.
  pointData?: PdfPointData[]; // Image XObject /PtData dictionary or array.
  hyperlink?: HyperlinkDef;
}
```

### FrameDef

```text
interface FrameDef extends ElementBase {
  type: 'frame';
  clip?: boolean; // Whether the frame clips its children to its bounds. Default true.
  border?: BorderDef;
  padding?: Padding;
  rotation?: number; // Frame rotation angle in degrees (counter-clockwise in page coordinates).
  rotationOriginX?: number; // Rotation origin X relative to the frame, pt. Default is 0.
  rotationOriginY?: number; // Rotation origin Y relative to the frame, pt. Default is 0.
  affineTransform?: [number, number, number, number, number, number]; // Maps frame-local top-down coordinates into its parent coordinate space.
  pdfForm?: PdfFormXObjectDef; // Original PDF Form XObject boundary and dictionary metadata.
  hyperlink?: HyperlinkDef;
  clipPath?: {
    d: string;
    fillRule?: 'nonzero' | 'evenodd';
  };
  transparencyGroup?: boolean; // Preserves a PDF transparency-group boundary when isolation and knockout are both disabled.
  isolated?: boolean;
  knockout?: boolean; // Knockout transparency group (PDF /Group /K).
  softMask?: FrameSoftMaskDef; // Soft mask applied while compositing this frame (PDF ExtGState /SMask).
  deviceParams?: DeviceParamsDef; // Device print-production parameters (PDF ExtGState /TR /BG /UCR /HT).
  elements?: ElementDef[];
}
```

### PdfFormXObjectDef

```text
interface PdfFormXObjectDef {
  paintScope?: PdfFormScopeDef;
  bbox: [number, number, number, number];
  matrix: [number, number, number, number, number, number];
  invocationMatrix: [number, number, number, number, number, number]; // CTM in effect immediately before the Form /Matrix is concatenated.
  formType?: 1;
  group?: Record<string, PdfRawValueDef>;
  reference?: Record<string, PdfRawValueDef>;
  metadata?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  pieceInfo?: Record<string, PdfRawValueDef>;
  lastModified?: PdfRawValueDef;
  structParent?: number;
  structParents?: number;
  opi?: PdfOpiMetadataDef;
  name?: string;
  measure?: PdfMeasurement; // Form /Measure dictionary connected to the shared coordinate model.
  pointData?: PdfPointData[]; // Form /PtData dictionary or array connected to geospatial point data.
}
```

### PdfPageTransitionDef

```text
// Page presentation transition (ISO 32000 transition dictionary).
interface PdfPageTransitionDef {
  style?: 'Split' | 'Blinds' | 'Box' | 'Wipe' | 'Dissolve' | 'Glitter' | 'R' | 'Fly' | 'Push' | 'Cover' | 'Uncover' | 'Fade';
  duration?: number;
  dimension?: 'H' | 'V';
  motion?: 'I' | 'O';
  direction?: number | 'None';
  scale?: number;
  rectangular?: boolean;
}
```

### PdfOpiMetadataDef

```text
interface PdfOpiMetadataDef {
  version: '1.3' | '2.0';
  entries: Record<string, PdfRawValueDef>;
}
```

### PdfImageAlternateDef

```text
interface PdfImageAlternateDef {
  source: string;
  defaultForPrinting?: boolean;
}
```

### PdfCmykJpegDef

```text
// DeviceCMYK DCT stream and its PDF sample interpretation before preview conversion.
interface PdfCmykJpegDef {
  /** Original image soft mask, with independent dimensions and decoding parameters. */
  softMask?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  data: Uint8Array;
  previewDigest: string;
  decode?: number[];
  colorTransform?: 0 | 1;
}
```

### PdfSourceTextRunDef

```text
// Original coded text and font resources for a source-backed text run.
interface PdfSourceTextRunDef {
  actualText?: string;
  font: Record<string, PdfRawValueDef>;
  matrix: [number, number, number, number, number, number];
  size: number;
  horizontalScale: number;
  charSpacing: number;
  wordSpacing: number;
  rise: number;
  segments: Array<Uint8Array | number>;
}
```

## Referenced definitions (no direct import)

### FrameSoftMaskDef (local to FrameDef)

```text
interface FrameSoftMaskDef {
  /** Original mask group extent relative to the frame and native /BC components. */
  pdfSource?: {
    x: number;
    y: number;
    width: number;
    height: number;
    backdrop?: number[];
  };
  type: 'luminosity' | 'alpha';
  colorSpace?: PdfProcessColorSpaceDef; // Blending color space of the soft-mask transparency group.
  isolated?: boolean; // Isolation flag of the soft-mask transparency group.
  knockout?: boolean; // Knockout flag of the soft-mask transparency group.
  backdrop?: [number, number, number]; // /BC backdrop color (DeviceRGB 0-1) for a luminosity mask. Default black.
  elements: ElementDef[];
  transferFunction?: 'Identity' | TransferFunctionDef; // Optional /SMask /TR transfer function remapping the mask value (0..1).
}
```

## Referenced contracts

* [PdfMeasurement, PdfPointData](../pdf/measurement.md)
* [PdfRawValueDef](actions.md)
* [PdfProcessColorSpaceDef](colors.md)
* [DeviceParamsDef, TransferFunctionDef](device.md)
* [ElementBase, ElementDef, Expression, HyperlinkDef](elements.md)
* [FillDef](paint.md)
* [PdfFormScopeDef, PdfSourceImageDef](structure.md)
* [BorderDef, Padding](text.md)
