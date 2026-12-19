---
type: reference
title: "Shapes, frames, images and imported vectors"
description: "Use local geometry."
package_version: "1.0.3"
---

# Shapes, frames, images and imported vectors

Use local geometry. Preserve imported transformations and resource identifiers when moving PDF elements. ImageDef.lazy has no effect in this release. For imported image streams, text runs and native paints, follow the [PDF import guide](../../output/import.md).

[Usage guide](../../elements/graphics.md) · [Import rules](../lookup.md)

## Type-only exports

### LineDef

```text
interface LineDef extends ElementBase {
  type: 'line';
  /** Line width (pt) */
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  lineColor?: string;
}
```

### RectangleDef

```text
interface RectangleDef extends ElementBase {
  type: 'rectangle';
  /** Corner radius in pt. */
  radius?: number;
  /** Per-corner radius in pt. */
  cornerRadii?: {
      topLeft?: number;
      topRight?: number;
      bottomRight?: number;
      bottomLeft?: number;
  };
  fill?: FillDef;
  stroke?: string;
  /** Stroke width (pt) */
  strokeWidth?: number;
}
```

### EllipseDef

```text
interface EllipseDef extends ElementBase {
  type: 'ellipse';
  fill?: FillDef;
  stroke?: string;
  /** Stroke width (pt) */
  strokeWidth?: number;
}
```

### PathDef

```text
interface PathDef extends ElementBase {
  type: 'path';
  d: string;
  /** Compact shared vector definitions retained from an immutable PDF paint run. */
  pdfSourceVector?: PdfSourceVectorDef;
  /** Maps path coordinates into element-local coordinates before painting. */
  affineTransform?: [number, number, number, number, number, number];
  viewBox?: [number, number, number, number];
  fill?: FillDef;
  fillRule?: 'nonzero' | 'evenodd';
  fillOpacity?: number;
  stroke?: FillDef;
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
  /** Local outline that was used to bind an imported text run. */
  sourcePath?: string;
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
  scaleMode?: 'clip' | 'fillFrame' | 'retainShape' | 'realSize';
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  onError?: 'error' | 'blank' | 'icon';
  lazy?: boolean;
  rotation?: 0 | 90 | 180 | 270;
  /** Unit-square image affine matrix in renderer coordinates */
  affineTransform?: [number, number, number, number, number, number];
  opacity?: number;
  /** PDF image /Interpolate sampling preference. */
  interpolate?: boolean;
  /** PDF alternate image variants. */
  alternates?: PdfImageAlternateDef[];
  /** Open Prepress Interface 1.3/2.0 proxy metadata. */
  opi?: PdfOpiMetadataDef;
  /** Image XObject /Measure dictionary. */
  measure?: PdfMeasurement;
  /** Image XObject /PtData dictionary or array. */
  pointData?: PdfPointData[];
  /** Hyperlink */
  hyperlink?: HyperlinkDef;
}
```

### FrameDef

```text
interface FrameDef extends ElementBase {
  type: 'frame';
  /** Whether the frame clips its children to its bounds. Default true. */
  clip?: boolean;
  border?: BorderDef;
  padding?: Padding;
  /** Frame rotation angle in degrees (counter-clockwise in page coordinates). */
  rotation?: number;
  /** Rotation origin X relative to the frame, pt. Default is 0. */
  rotationOriginX?: number;
  /** Rotation origin Y relative to the frame, pt. Default is 0. */
  rotationOriginY?: number;
  /** Maps frame-local top-down coordinates into its parent coordinate space. */
  affineTransform?: [number, number, number, number, number, number];
  /** Original PDF Form XObject boundary and dictionary metadata. */
  pdfForm?: PdfFormXObjectDef;
  /** Hyperlink */
  hyperlink?: HyperlinkDef;
  clipPath?: {
      d: string;
      fillRule?: 'nonzero' | 'evenodd';
  };
  /** Preserves a PDF transparency-group boundary when isolation and knockout are both disabled. */
  transparencyGroup?: boolean;
  isolated?: boolean;
  /** Knockout transparency group (PDF /Group /K). */
  knockout?: boolean;
  /** Soft mask applied while compositing this frame (PDF ExtGState /SMask). */
  softMask?: FrameSoftMaskDef;
  /** Device print-production parameters (PDF ExtGState /TR /BG /UCR /HT). */
  deviceParams?: DeviceParamsDef;
  elements?: ElementDef[];
}
```

### PdfFormXObjectDef

```text
interface PdfFormXObjectDef {
  paintScope?: PdfFormScopeDef;
  bbox: [number, number, number, number];
  matrix: [number, number, number, number, number, number];
  /** CTM in effect immediately before the Form /Matrix is concatenated. */
  invocationMatrix: [number, number, number, number, number, number];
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
  /** Form /Measure dictionary connected to the shared coordinate model. */
  measure?: PdfMeasurement;
  /** Form /PtData dictionary or array connected to geospatial point data. */
  pointData?: PdfPointData[];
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

### FrameSoftMaskDef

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
  /** Blending color space of the soft-mask transparency group. */
  colorSpace?: PdfProcessColorSpaceDef;
  /** Isolation flag of the soft-mask transparency group. */
  isolated?: boolean;
  /** Knockout flag of the soft-mask transparency group. */
  knockout?: boolean;
  /** /BC backdrop color (DeviceRGB 0-1) for a luminosity mask. Default black. */
  backdrop?: [number, number, number];
  elements: ElementDef[];
  /** Optional /SMask /TR transfer function remapping the mask value (0..1). */
  transferFunction?: 'Identity' | TransferFunctionDef;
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
