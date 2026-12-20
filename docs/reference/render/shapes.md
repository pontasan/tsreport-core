---
type: reference
title: "Drawable geometry, resources and interactive nodes"
description: "RenderLine, RenderRect, RenderPath, RenderImage, SVG and form nodes."
package_version: "1.1.0"
---

# Drawable geometry, resources and interactive nodes

Keep geometry relative to the parent. Resolve imageId against the document images. A form field and its appearance share the page rectangle.

[`tsreport-core`](../lookup.md) · [Draw without a template](../../advanced/nodes.md)

## Type-only exports

### RenderLine

```text
interface RenderLine extends RenderTransparencyState {
  tag?: StructureTag; // Tagged PDF structure tag for this graphic
  type: 'line';
  x1: number; // Start X (pt, relative to parent)
  y1: number; // Start Y (pt, relative to parent)
  x2: number; // End X (pt, relative to parent)
  y2: number; // End Y (pt, relative to parent)
  lineWidth: number; // Line width (pt)
  color: string; // Line color ("#RRGGBB")
  dash?: number[]; // Dash pattern (pt) [dash length, gap, ...]
  blendMode?: BlendMode; // Blend mode applied while drawing this line
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this line
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this line
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
}
```

### RenderRect

```text
// Rectangle drawing
interface RenderRect extends RenderTransparencyState {
  tag?: StructureTag; // Tagged PDF structure tag for this graphic
  type: 'rect';
  x: number; // X coordinate relative to parent (pt)
  y: number; // Y coordinate relative to parent (pt)
  width: number; // Width (pt)
  height: number; // Height (pt)
  radius?: number; // Corner radius (pt)
  /** Per-corner radii (pt) */
  cornerRadii?: {
    topLeft?: number;
    topRight?: number;
    bottomRight?: number;
    bottomLeft?: number;
  };
  fill?: PaintValue; // Fill paint
  stroke?: string; // Stroke color ("#RRGGBB")
  strokeWidth?: number; // Stroke width (pt)
  blendMode?: BlendMode; // Blend mode applied while drawing this rectangle
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this rectangle
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this rectangle
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
}
```

### RenderEllipse

```text
// Ellipse drawing
interface RenderEllipse extends RenderTransparencyState {
  tag?: StructureTag; // Tagged PDF structure tag for this graphic
  type: 'ellipse';
  cx: number; // Center X (pt, relative to parent)
  cy: number; // Center Y (pt, relative to parent)
  rx: number; // X radius (pt)
  ry: number; // Y radius (pt)
  fill?: PaintValue; // Fill paint
  stroke?: string; // Stroke color ("#RRGGBB")
  strokeWidth?: number; // Stroke width (pt)
  blendMode?: BlendMode; // Blend mode applied while drawing this ellipse
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this ellipse
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this ellipse
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
}
```

### RenderPath

```text
// Arbitrary path drawing (SVG elements and vector shapes)
interface RenderPath extends RenderTransparencyState {
  type: 'path';
  commands: Uint8Array; // Path commands (Uint8Array: MoveTo, LineTo, CubicTo, Close)
  coords: Float32Array; // Coordinate values (Float32Array, pt)
  pdfSourceVector?: RenderPdfSourceVector; // Shared immutable source vectors and their page-space placements.
  affineTransform?: [number, number, number, number, number, number]; // Affine transform applied to geometry and stroke parameters during painting.
  fill?: PaintValue; // Fill paint
  fillRule?: 'nonzero' | 'evenodd';
  fillOpacity?: number;
  stroke?: PaintValue; // Stroke paint
  strokeWidth?: number; // Stroke width (pt)
  strokeOpacity?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
  blendMode?: BlendMode; // Blend mode applied while drawing this path
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this path
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this path
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
  tag?: StructureTag; // Structure tag (for Tagged PDF)
}
```

### RenderImage

```text
// Image drawing
interface RenderImage extends RenderTransparencyState {
  pdfCmykJpeg?: PdfCmykJpegDef;
  pdfSourceImage?: PdfSourceImageDef;
  type: 'image';
  x: number; // X coordinate relative to parent (pt)
  y: number; // Y coordinate relative to parent (pt)
  width: number; // Width (pt)
  height: number; // Height (pt)
  imageId: string; // Image resource key
  rotation?: 0 | 90 | 180 | 270;
  affineTransform?: [number, number, number, number, number, number]; // Unit-square image affine matrix in renderer coordinates
  opacity?: number;
  interpolate?: boolean; // Image resampling preference carried from PDF /Interpolate.
  /** Alternate image resources carried from PDF /Alternates. */
  alternates?: Array<{
    imageId: string;
    defaultForPrinting?: boolean;
  }>;
  opi?: PdfOpiMetadataDef; // Open Prepress Interface proxy metadata.
  measure?: PdfMeasurement; // Image XObject measurement semantics.
  pointData?: PdfPointData[]; // Image XObject point-data semantics.
  blendMode?: BlendMode; // Blend mode applied while drawing this image
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this image
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this image
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
  link?: RenderLink; // Hyperlink info
  tag?: StructureTag; // Structure tag (for Tagged PDF)
}
```

### RenderSvg

```text
// SVG drawing
interface RenderSvg extends RenderTransparencyState {
  type: 'svg';
  x: number; // X coordinate relative to parent (pt)
  y: number; // Y coordinate relative to parent (pt)
  width: number; // Width (pt)
  height: number; // Height (pt)
  svgData: string; // SVG content string
  blendMode?: BlendMode; // Blend mode applied while drawing this SVG
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this SVG
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this SVG
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
  tag?: StructureTag; // Structure tag (for Tagged PDF)
}
```

## Referenced definitions (no direct import)

### RenderFormField (local to RenderNode)

```text
interface RenderFormField extends RenderTransparencyState {
  type: 'formField';
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature';
  name: string;
  value?: string; // text/dropdown/listbox: selected value
  checked?: boolean; // checkbox/radio: on state
  exportValue?: string; // checkbox/radio on-state export value (default 'Yes')
  options?: RenderFormFieldOption[]; // dropdown/listbox choices
  editable?: boolean;
  multiSelect?: boolean;
  caption?: string; // pushbutton caption
  action?: string; // pushbutton URI action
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
  additionalActions?: Partial<Record<'K' | 'F' | 'V' | 'C', PdfActionDef>>; // Field /AA actions (K/F/V/C), retained as non-executable action models.
  calculationOrder?: number;
  maxLength?: number;
  borderColor?: string;
  backgroundColor?: string;
}
```

### RenderLink (local to RenderGroup)

```text
interface RenderLink {
  type: 'uri' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage'; // Link type
  target: string; // Link target (URL, anchor name, page number)
  remoteDocument?: string; // Remote PDF file path (for remotePage/remoteAnchor)
}
```

### RenderPdfSourceVector (local to RenderPath)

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

### RenderFormFieldOption (local to RenderFormField)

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
