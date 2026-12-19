---
type: reference
title: "Backend contract and render lifecycle"
description: "Implement the required RenderBackend methods and keep save and restore balanced."
package_version: "1.0.3"
---

# Backend contract and render lifecycle

Implement the required RenderBackend methods and keep save and restore balanced. render owns document setup. renderPage owns a single page and needs its resources supplied separately.

[Usage guide](../../advanced/nodes.md) · [Import rules](../lookup.md)

## Runtime exports

### render

```text
// Render the entire document Full lifecycle including beginDocument / endDocument.
function render(doc: RenderDocument, backend: RenderBackend): void;
```

### renderPage

```text
// Render a single page Used when drawing just one page, e.g. in the editor. Does not call beginDocument / endDocument.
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
  /** Starts clean document state while retaining immutable constructor configuration. */
  beginDocument(): void;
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
  /** Draw a run of overprinted paths and return the number consumed, or zero for individual painting. */
  drawOverprintPaths?(nodes: readonly RenderNode[], start: number): number;
  /** Raster backends capture an overprinted object so native colorants survive compositing. */
  beginOverprintObject?(node?: RenderNode): void;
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
  /** Draw by passing an SVG path d string directly to the backend implementation. A return value of true means it was drawn; on false/undefined the caller falls back. */
  drawPathData?(d: string, transform: [number, number, number, number, number, number], options?: ShapeDrawOptions): boolean;
  /** Extended path drawing with solid or gradient paints. */
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void;
  /** Draw immutable shared vector definitions through affine instances. */
  drawPdfSourceVector?(source: RenderPdfSourceVector, options: PathPaintOptions): void;
  drawSvg?(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, options?: ImageDrawOptions): void;
  /** Draw an image from raw data (for SVG <image href="data:...">). Backends without an implementation fall back to going through drawImage(imageId). */
  drawImageData?(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void;
  drawImageAffine?(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  /** Draw a raw-data image with an arbitrary affine matrix (for SVG data URIs). */
  drawImageDataAffine?(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void;
  /** Add a link annotation (for the PDF backend) */
  addAnnotation?(pageIndex: number, annotation: LinkAnnotation): void;
  /** Set the bookmark list (for the PDF backend) */
  setBookmarks?(bookmarks: BookmarkEntry[]): void;
  /** Set the anchor list (for the PDF backend) */
  setAnchors?(anchors: AnchorEntry[]): void;
  /** Merge document resources below constructor-supplied resources. Call after beginDocument and before beginPage. The next beginDocument discards them. */
  setImages?(images: Record<string, string | Uint8Array>): void;
  /** Enable Tagged PDF mode */
  setTagged?(lang?: string, roleMap?: Record<string, string>, structureNamespaces?: StructureNamespace[], pronunciationLexiconFileIndexes?: number[]): void;
  /** Begin tagged content (BDC / BMC) */
  /** Interactive form field (AcroForm widget). Preview backends draw the initial appearance; the PDF backend also emits the interactive field. */
  drawFormField?(x: number, y: number, width: number, height: number, field: RenderFormField): void;
  /** Returns true when cached content was composited and the renderer must skip the node. */
  beginContentGroup?(node: RenderNode, index: number, page: RenderPage): boolean | void;
  endContentGroup?(): void;
  /** Capture a preserved PDF Form XObject in its local top-down coordinate system. */
  drawFormPaints?(group: RenderGroup): boolean;
  beginPdfForm?(form: PdfFormXObjectDef): void;
  endPdfForm?(): void;
  beginOptionalContent?(group: RenderOptionalContent): void;
  endOptionalContent?(): void;
  beginSoftMask?(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction, x?: number, y?: number, colorSpace?: PdfProcessColorSpaceDef, isolated?: boolean, knockout?: boolean, pdfSource?: FrameSoftMaskDef['pdfSource']): void;
  endSoftMask?(): void;
  beginTransparencyGroup?(width: number, height: number, options: TransparencyGroupOptions, children?: readonly RenderNode[]): void;
  endTransparencyGroup?(): void;
  /** Raster backend can apply constant alpha directly when the subtree has exactly one solid paint. */
  directSinglePaintGroupOpacity?: boolean;
  /** Capture one direct child as a single transparency-group compositing object. */
  beginTransparencyObject?(node?: RenderNode): void;
  endTransparencyObject?(): void;
  beginTaggedContent?(tag: StructureTag): void;
  /** End tagged content (EMC) */
  endTaggedContent?(): void;
}
```

### TextDrawOptions

```text
interface TextDrawOptions {
  /** Replacement text for extraction and accessibility. */
  actualText?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  hAlign?: 'left' | 'center' | 'right';
  /** Text block width (pt, used for hAlign calculation) */
  width?: number;
  /** Variable Font axis values */
  variation?: Record<string, number>;
  /** Writing direction */
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  /** Resolved visual text direction. */
  direction?: 'ltr' | 'rtl';
  /** Specify glyph IDs directly (bypasses cmap) */
  glyphIds?: number[];
  /** Whether to outline the text (draw glyph paths) */
  outlineText?: boolean;
  /** PDF font program handling. Non-PDF backends ignore this property. */
  pdfFontMode?: 'embedded' | 'reference';
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  /** Extra spacing per glyph (pt, letter spacing / justify distribution). Ignored when glyphRun is present (spacing is already baked into its advances). */
  letterSpacing?: number;
  /** Horizontal text scale multiplier. Default is 1. */
  horizontalScale?: number;
  /** Explicit baseline offset from the supplied Y coordinate. */
  baselineOffset?: number;
  /** Shaped glyph run from the layout engine (authoritative glyphs + positions) */
  glyphRun?: RenderGlyphRun;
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
  /** Link type */
  type: 'uri' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage';
  /** Link target */
  target: string;
  /** Remote PDF file path */
  remoteDocument?: string;
  /** Link area rectangle (pt, page coordinate system) */
  x: number;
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
  /** Complete outline destination; overrides pageIndex/y when present. */
  destination?: PdfDestinationDef;
  /** Viewer-bound outline action; mutually exclusive with destination. */
  action?: PdfActionDef;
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

### ImageDrawOptions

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

### TransparencyGroupOptions

```text
interface TransparencyGroupOptions {
  /** PDF /Group /I: composite against a fully transparent backdrop. */
  isolated: boolean;
  /** PDF /Group /K: knockout group. */
  knockout: boolean;
  /** Constant alpha (PDF /ca /CA) applied to the composited group, if < 1. */
  opacity?: number;
  /** Whether a soft mask was captured (beginSoftMask/endSoftMask) for this group. */
  hasSoftMask: boolean;
  /** A masked imported transparency Form already constitutes one compositing object. */
  singleMaskedForm?: boolean;
  /** Lower-left/top-left origin of the group's device-space bounds. */
  x?: number;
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
