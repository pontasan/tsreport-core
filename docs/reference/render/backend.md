---
type: reference
title: "Backend contract and render lifecycle"
description: "render, renderPage, renderToPdf and the RenderBackend lifecycle."
package_version: "1.1.0"
---

# Backend contract and render lifecycle

render handles document setup and page traversal. renderPage performs a synchronous page pass with caller-supplied resources. For embedded images on Canvas await CanvasBackend.renderPage.

[`tsreport-core`](../lookup.md) · [Draw without a template](../../advanced/nodes.md)

## Runtime exports

### render

```text
// Calls beginDocument and endDocument.
function render(doc: RenderDocument, backend: RenderBackend): void;
```

### renderPage

```text
// Runs page lifecycle only.
function renderPage(page: RenderPage, backend: RenderBackend): void;
```

### renderToPdf

```text
// Convert a RenderDocument into PDF bytes. Convenience API bundling PdfBackend creation → render → toUint8Array into a single call.
function renderToPdf(doc: RenderDocument, options: PdfBackendOptions): Uint8Array;
```

## Type-only exports

### RenderBackend

```text
interface RenderBackend {
  beginDocument(): void; // Starts clean document state while retaining immutable constructor configuration.
  endDocument(): void;
  beginPage(width: number, height: number, options?: {
    transparencyGroup?: RenderPageTransparencyGroup;
  }): void;
  endPage(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  transform?(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clip(x: number, y: number, width: number, height: number): void;
  clipPath(commands: Uint8Array, coords: Float32Array, fillRule?: 'nonzero' | 'evenodd'): void;
  setOpacity(opacity: number): void;
  setBlendMode?(mode: BlendMode): void;
  setOverprint?(fill: boolean, stroke: boolean, mode: OverprintMode): void;
  drawOverprintPaths?(nodes: readonly RenderNode[], start: number): number; // Draw a run of overprinted paths and return the number consumed, or zero for individual painting.
  beginOverprintObject?(node?: RenderNode): void; // Raster backends capture an overprinted object so native colorants survive compositing.
  endOverprintObject?(): void;
  setRenderingIntent?(intent: RenderingIntent): void;
  setTransparencyParameters?(alphaIsShape: boolean | undefined, textKnockout: boolean | undefined): void;
  setDeviceParams?(params: RenderDeviceParams): void;
  beginDeviceParams?(params: RenderDeviceParams): void;
  endDeviceParams?(): void;
  drawText(x: number, y: number, text: string, fontId: string, fontSize: number, color: string, options?: TextDrawOptions): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, lineWidth: number, color: string, dash?: number[]): void;
  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void;
  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void;
  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void;
  drawPathData?(d: string, transform: [number, number, number, number, number, number], options?: ShapeDrawOptions): boolean; // Draw by passing an SVG path d string directly to the backend implementation. A return value of true means it was drawn; on false/undefined the caller falls back.
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void; // Extended path drawing with solid or gradient paints.
  drawPdfSourceVector?(source: RenderPdfSourceVector, options: PathPaintOptions): void; // Draw immutable shared vector definitions through affine instances.
  drawSvg?(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageData?(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void; // Draw an image from raw data (for SVG <image href="data:...">). Backends without an implementation fall back to going through drawImage(imageId).
  drawImageAffine?(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageDataAffine?(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void; // Draw a raw-data image with an arbitrary affine matrix (for SVG data URIs).
  addAnnotation?(pageIndex: number, annotation: LinkAnnotation): void; // Add a link annotation (for the PDF backend)
  setBookmarks?(bookmarks: BookmarkEntry[]): void; // Set the bookmark list (for the PDF backend)
  setAnchors?(anchors: AnchorEntry[]): void; // Set the anchor list (for the PDF backend)
  setImages?(images: Record<string, string | Uint8Array>): void; // Merge document resources below constructor-supplied resources. Call after beginDocument and before beginPage. The next beginDocument discards them.
  setTagged?(lang?: string, roleMap?: Record<string, string>, structureNamespaces?: StructureNamespace[], pronunciationLexiconFileIndexes?: number[]): void; // Enable Tagged PDF mode
  /** Begin tagged content (BDC / BMC) */
  drawFormField?(x: number, y: number, width: number, height: number, field: RenderFormField): void; // Interactive form field (AcroForm widget). Preview backends draw the initial appearance; the PDF backend also emits the interactive field.
  beginContentGroup?(node: RenderNode, index: number, page: RenderPage): boolean | void; // Returns true when cached content was composited and the renderer must skip the node.
  endContentGroup?(): void;
  drawFormPaints?(group: RenderGroup): boolean; // Capture a preserved PDF Form XObject in its local top-down coordinate system.
  beginPdfForm?(form: PdfFormXObjectDef): void;
  endPdfForm?(): void;
  beginOptionalContent?(group: RenderOptionalContent): void;
  endOptionalContent?(): void;
  beginSoftMask?(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction, x?: number, y?: number, colorSpace?: PdfProcessColorSpaceDef, isolated?: boolean, knockout?: boolean, pdfSource?: FrameSoftMaskDef['pdfSource']): void;
  endSoftMask?(): void;
  beginTransparencyGroup?(width: number, height: number, options: TransparencyGroupOptions, children?: readonly RenderNode[]): void;
  endTransparencyGroup?(): void;
  directSinglePaintGroupOpacity?: boolean; // Raster backend can apply constant alpha directly when the subtree has exactly one solid paint.
  beginTransparencyObject?(node?: RenderNode): void; // Capture one direct child as a single transparency-group compositing object.
  endTransparencyObject?(): void;
  beginTaggedContent?(tag: StructureTag): void;
  endTaggedContent?(): void; // End tagged content (EMC)
}
```

### TextDrawOptions

```text
interface TextDrawOptions {
  actualText?: string; // Replacement text for extraction and accessibility.
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  hAlign?: 'left' | 'center' | 'right';
  width?: number; // Text block width (pt, used for hAlign calculation)
  variation?: Record<string, number>; // Variable Font axis values
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr'; // Writing direction
  direction?: 'ltr' | 'rtl'; // Resolved visual text direction.
  glyphIds?: number[]; // Specify glyph IDs directly (bypasses cmap)
  outlineText?: boolean; // Whether to outline the text (draw glyph paths)
  pdfFontMode?: 'embedded' | 'reference'; // PDF font program handling. Non-PDF backends ignore this property.
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  letterSpacing?: number; // Extra spacing per glyph (pt, letter spacing / justify distribution). Ignored when glyphRun is present (spacing is already baked into its advances).
  horizontalScale?: number; // Horizontal text scale multiplier. Default is 1.
  baselineOffset?: number; // Explicit baseline offset from the supplied Y coordinate.
  glyphRun?: RenderGlyphRun; // Shaped glyph run from the layout engine (authoritative glyphs + positions)
}
```

### ShapeDrawOptions

```text
interface ShapeDrawOptions {
  fill?: string;
  stroke?: string;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth?: number;
  fillRule?: 'nonzero' | 'evenodd';
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
}
```

### RectCornerRadii

```text
interface RectCornerRadii {
  topLeft?: number;
  topRight?: number;
  bottomRight?: number;
  bottomLeft?: number;
}
```

### ResolvedRectCornerRadii

```text
interface ResolvedRectCornerRadii {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}
```

### RectDrawOptions

```text
interface RectDrawOptions extends ShapeDrawOptions {
  radius?: number;
  cornerRadii?: RectCornerRadii;
}
```

### PathPaintOptions

```text
interface PathPaintOptions {
  fill?: PaintValue;
  stroke?: PaintValue;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth?: number;
  fillRule?: 'nonzero' | 'evenodd';
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeMiterLimit?: number;
  strokeDasharray?: number[];
  strokeDashoffset?: number;
}
```

### LinkAnnotation

```text
// Link annotation (used when the backend supports it)
interface LinkAnnotation {
  type: 'uri' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage'; // Link type
  target: string; // Link target
  remoteDocument?: string; // Remote PDF file path
  x: number; // Link area rectangle (pt, page coordinate system)
  y: number;
  width: number;
  height: number;
}
```

### BookmarkEntry

```text
// Bookmark information
interface BookmarkEntry {
  label: string;
  level: number;
  pageIndex: number;
  y: number;
  destination?: PdfDestinationDef; // Complete outline destination; overrides pageIndex/y when present.
  action?: PdfActionDef; // Viewer-bound outline action; mutually exclusive with destination.
}
```

### AnchorEntry

```text
// Anchor information
interface AnchorEntry {
  name: string;
  pageIndex: number;
  y: number;
}
```

## Referenced definitions (no direct import)

### ImageDrawOptions (local to RenderBackend)

```text
interface ImageDrawOptions {
  pdfCmykJpeg?: PdfCmykJpegDef;
  pdfSourceImage?: PdfSourceImageDef;
  interpolate?: boolean;
  intent?: RenderingIntent;
  alternates?: Array<{
    imageId: string;
    defaultForPrinting?: boolean;
  }>;
  opi?: PdfOpiMetadataDef;
  measure?: PdfMeasurement;
  pointData?: PdfPointData[];
}
```

### TransparencyGroupOptions (local to RenderBackend)

```text
interface TransparencyGroupOptions {
  isolated: boolean; // PDF /Group /I: composite against a fully transparent backdrop.
  knockout: boolean; // PDF /Group /K: knockout group.
  opacity?: number; // Constant alpha (PDF /ca /CA) applied to the composited group, if < 1.
  hasSoftMask: boolean; // Whether a soft mask was captured (beginSoftMask/endSoftMask) for this group.
  singleMaskedForm?: boolean; // A masked imported transparency Form already constitutes one compositing object.
  x?: number; // Lower-left/top-left origin of the group's device-space bounds.
  y?: number;
}
```

## Referenced contracts

* [PdfMeasurement, PdfPointData](../pdf/measurement.md)
* [RenderDeviceParams, RenderTransferFunction](device.md)
* [PaintValue](paints.md)
* [PdfBackendOptions](pdf.md)
* [RenderFormField, RenderPdfSourceVector](shapes.md)
* [StructureNamespace, StructureTag](tags.md)
* [RenderGlyphRun](text.md)
* [BlendMode, OverprintMode, RenderDocument, RenderGroup, RenderNode, RenderOptionalContent, RenderPage, RenderPageTransparencyGroup, RenderingIntent](tree.md)
* [PdfActionDef, PdfDestinationDef](../template/actions.md)
* [PdfProcessColorSpaceDef](../template/colors.md)
* [FrameSoftMaskDef, PdfCmykJpegDef, PdfFormXObjectDef, PdfOpiMetadataDef](../template/graphics.md)
* [PdfSourceImageDef](../template/structure.md)
