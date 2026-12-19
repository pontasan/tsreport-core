---
type: reference
title: "Drawable geometry, resources and interactive nodes"
description: "Keep geometry in parent coordinates."
package_version: "1.0.3"
---

# Drawable geometry, resources and interactive nodes

Keep geometry in parent coordinates. Resolve imageId from document images. A form field and its appearance occupy the same page rectangle.

[Usage guide](../../advanced/nodes.md) · [Import rules](../lookup.md)

## Type-only exports

### RenderLine

```text
interface RenderLine extends RenderTransparencyState {
  /** Tagged PDF structure tag for this graphic */
  tag?: StructureTag;
  type: 'line';
  /** Start X (pt, relative to parent) */
  x1: number;
  /** Start Y (pt, relative to parent) */
  y1: number;
  /** End X (pt, relative to parent) */
  x2: number;
  /** End Y (pt, relative to parent) */
  y2: number;
  /** Line width (pt) */
  lineWidth: number;
  /** Line color ("#RRGGBB") */
  color: string;
  /** Dash pattern (pt) [dash length, gap, ...] */
  dash?: number[];
  /** Blend mode applied while drawing this line */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this line */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this line */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
}
```

### RenderRect

```text
// Rectangle drawing
interface RenderRect extends RenderTransparencyState {
  /** Tagged PDF structure tag for this graphic */
  tag?: StructureTag;
  type: 'rect';
  /** X coordinate relative to parent (pt) */
  x: number;
  /** Y coordinate relative to parent (pt) */
  y: number;
  /** Width (pt) */
  width: number;
  /** Height (pt) */
  height: number;
  /** Corner radius (pt) */
  radius?: number;
  /** Per-corner radii (pt) */
  cornerRadii?: {
      topLeft?: number;
      topRight?: number;
      bottomRight?: number;
      bottomLeft?: number;
  };
  /** Fill paint */
  fill?: PaintValue;
  /** Stroke color ("#RRGGBB") */
  stroke?: string;
  /** Stroke width (pt) */
  strokeWidth?: number;
  /** Blend mode applied while drawing this rectangle */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this rectangle */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this rectangle */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
}
```

### RenderEllipse

```text
// Ellipse drawing
interface RenderEllipse extends RenderTransparencyState {
  /** Tagged PDF structure tag for this graphic */
  tag?: StructureTag;
  type: 'ellipse';
  /** Center X (pt, relative to parent) */
  cx: number;
  /** Center Y (pt, relative to parent) */
  cy: number;
  /** X radius (pt) */
  rx: number;
  /** Y radius (pt) */
  ry: number;
  /** Fill paint */
  fill?: PaintValue;
  /** Stroke color ("#RRGGBB") */
  stroke?: string;
  /** Stroke width (pt) */
  strokeWidth?: number;
  /** Blend mode applied while drawing this ellipse */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this ellipse */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this ellipse */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
}
```

### RenderPath

```text
// Arbitrary path drawing (SVG elements and vector shapes)
interface RenderPath extends RenderTransparencyState {
  type: 'path';
  /** Path commands (Uint8Array: MoveTo, LineTo, CubicTo, Close) */
  commands: Uint8Array;
  /** Coordinate values (Float32Array, pt) */
  coords: Float32Array;
  /** Shared immutable source vectors and their page-space placements. */
  pdfSourceVector?: RenderPdfSourceVector;
  /** Affine transform applied to geometry and stroke parameters during painting. */
  affineTransform?: [number, number, number, number, number, number];
  /** Fill paint */
  fill?: PaintValue;
  fillRule?: 'nonzero' | 'evenodd';
  fillOpacity?: number;
  /** Stroke paint */
  stroke?: PaintValue;
  /** Stroke width (pt) */
  strokeWidth?: number;
  strokeOpacity?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
  /** Blend mode applied while drawing this path */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this path */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this path */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
  /** Structure tag (for Tagged PDF) */
  tag?: StructureTag;
}
```

### RenderImage

```text
// Image drawing
interface RenderImage extends RenderTransparencyState {
  pdfCmykJpeg?: PdfCmykJpegDef;
  pdfSourceImage?: PdfSourceImageDef;
  type: 'image';
  /** X coordinate relative to parent (pt) */
  x: number;
  /** Y coordinate relative to parent (pt) */
  y: number;
  /** Width (pt) */
  width: number;
  /** Height (pt) */
  height: number;
  /** Image resource key */
  imageId: string;
  rotation?: 0 | 90 | 180 | 270;
  /** Unit-square image affine matrix in renderer coordinates */
  affineTransform?: [number, number, number, number, number, number];
  opacity?: number;
  /** Image resampling preference carried from PDF /Interpolate. */
  interpolate?: boolean;
  /** Alternate image resources carried from PDF /Alternates. */
  alternates?: Array<{
      imageId: string;
      defaultForPrinting?: boolean;
  }>;
  /** Open Prepress Interface proxy metadata. */
  opi?: PdfOpiMetadataDef;
  /** Image XObject measurement semantics. */
  measure?: PdfMeasurement;
  /** Image XObject point-data semantics. */
  pointData?: PdfPointData[];
  /** Blend mode applied while drawing this image */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this image */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this image */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
  /** Hyperlink info */
  link?: RenderLink;
  /** Structure tag (for Tagged PDF) */
  tag?: StructureTag;
}
```

### RenderSvg

```text
// SVG drawing
interface RenderSvg extends RenderTransparencyState {
  type: 'svg';
  /** X coordinate relative to parent (pt) */
  x: number;
  /** Y coordinate relative to parent (pt) */
  y: number;
  /** Width (pt) */
  width: number;
  /** Height (pt) */
  height: number;
  /** SVG content string */
  svgData: string;
  /** Blend mode applied while drawing this SVG */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this SVG */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this SVG */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
  /** Structure tag (for Tagged PDF) */
  tag?: StructureTag;
}
```

## Referenced definitions (no direct import)

### RenderFormField

```text
interface RenderFormField extends RenderTransparencyState {
  type: 'formField';
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature';
  name: string;
  /** text/dropdown/listbox: selected value */
  value?: string;
  /** checkbox/radio: on state */
  checked?: boolean;
  /** checkbox/radio on-state export value (default 'Yes') */
  exportValue?: string;
  /** dropdown/listbox choices */
  options?: RenderFormFieldOption[];
  editable?: boolean;
  multiSelect?: boolean;
  /** pushbutton caption */
  caption?: string;
  /** pushbutton URI action */
  action?: string;
  fontId: string;
  fontSize: number;
  color: string;
  multiline?: boolean;
  readOnly?: boolean;
  required?: boolean;
  noExport?: boolean;
  password?: boolean;
  fileSelect?: boolean;
  doNotSpellCheck?: boolean;
  doNotScroll?: boolean;
  comb?: boolean;
  richText?: string;
  richTextStream?: Uint8Array;
  defaultStyle?: string;
  valueStream?: Uint8Array;
  defaultValue?: string;
  sort?: boolean;
  commitOnSelectionChange?: boolean;
  radiosInUnison?: boolean;
  /** Field /AA actions (K/F/V/C), retained as non-executable action models. */
  additionalActions?: Partial<Record<'K' | 'F' | 'V' | 'C', PdfActionDef>>;
  calculationOrder?: number;
  maxLength?: number;
  borderColor?: string;
  backgroundColor?: string;
}
```

### RenderLink

```text
interface RenderLink {
  /** Link type */
  type: 'uri' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage';
  /** Link target (URL, anchor name, page number) */
  target: string;
  /** Remote PDF file path (for remotePage/remoteAnchor) */
  remoteDocument?: string;
}
```

### RenderPdfSourceVector

```text
interface RenderPdfSourceVector {
  textRun?: PdfSourceTextRunDef;
  definitions: Array<{
      commands: Uint8Array;
      coords: Float32Array;
  }>;
  instances: Array<{
      definitionIndex: number;
      matrix: [number, number, number, number, number, number];
  }>;
}
```

### RenderFormFieldOption

```text
// Line segment drawing Interactive form field (AcroForm widget + preview appearance). One choice in a dropdown/listbox render field.
interface RenderFormFieldOption {
  value: string;
  label: string;
}
```

## Referenced contracts

* [PdfMeasurement, PdfPointData](../pdf/measurement.md)
* [PaintValue](paints.md)
* [StructureTag](tags.md)
* [BlendMode, OverprintMode, RenderTransparencyState, RenderingIntent](tree.md)
* [PdfActionDef](../template/actions.md)
* [PdfCmykJpegDef, PdfOpiMetadataDef, PdfSourceTextRunDef](../template/graphics.md)
* [PdfSourceImageDef](../template/structure.md)
