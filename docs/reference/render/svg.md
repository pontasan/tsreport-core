---
type: reference
title: "SVG page backend"
description: "SvgBackend, SvgBackendOptions and getPages."
package_version: "1.1.0"
---

# SVG page backend

Use render(doc, backend) then backend.getPages() for one SVG string per page. Supply fonts for glyph outlines. Use parseSvg to read SVG input.

[`tsreport-core`](../lookup.md) · [Preview PDF bytes or render Canvas, PNG and SVG](../../output/preview.md)

## Runtime exports

### SvgBackend

```text
// SVG backend Produces one complete <svg> string per page; call getPages() after endDocument() (or after the last endPage() when driving pages manually).
class SvgBackend implements RenderBackend {
  constructor(options?: SvgBackendOptions);
  getPages(): string[]; // Complete <svg> document per page (available after the pages were ended)
  beginDocument(): void;
  endDocument(): void;
  beginPage(width: number, height: number): void;
  endPage(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clip(x: number, y: number, width: number, height: number): void;
  clipPath(commands: Uint8Array, coords: Float32Array, fillRule?: 'nonzero' | 'evenodd'): void;
  setOpacity(opacity: number): void;
  setBlendMode(mode: BlendMode): void;
  setOverprint(fill: boolean, stroke: boolean, mode: OverprintMode): void;
  setRenderingIntent(_intent: RenderingIntent): void;
  setTransparencyParameters(alphaIsShape: boolean | undefined, textKnockout: boolean | undefined): void;
  beginSoftMask(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction, x?: number, y?: number): void;
  endSoftMask(): void;
  beginTransparencyGroup(_width: number, _height: number, options: TransparencyGroupOptions): void;
  endTransparencyGroup(): void;
  drawText(x: number, y: number, text: string, fontId: string, fontSize: number, color: string, options?: TextDrawOptions): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, lineWidth: number, color: string, dash?: number[]): void;
  drawFormField(x: number, y: number, width: number, height: number, field: RenderFormField): void;
  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void;
  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void;
  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void;
  drawPathData(d: string, transform: [number, number, number, number, number, number], options?: ShapeDrawOptions): boolean;
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void;
  drawSvg(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageData(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void;
  drawImageAffine(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageDataAffine(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void;
  setImages(images: Record<string, string | Uint8Array>): void;
  addAnnotation(_pageIndex: number, _annotation: LinkAnnotation): void;
  setBookmarks(_bookmarks: BookmarkEntry[]): void;
  setAnchors(_anchors: AnchorEntry[]): void;
  setTagged(_lang?: string, _roleMap?: Record<string, string>): void;
  beginTaggedContent(_tag: StructureTag): void;
  endTaggedContent(): void;
}
```

## Type-only exports

### SvgBackendOptions

```text
interface SvgBackendOptions {
  fonts?: Record<string, Font>; // fontId → Font mapping (when specified, glyph outlines are drawn as paths)
  images?: Record<string, string | Uint8Array>; // Image resources (imageId → base64/data URI string or binary)
  background?: string | null; // Page background color (null for no background fill, default: '#FFFFFF')
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [AnchorEntry, BookmarkEntry, ImageDrawOptions, LinkAnnotation, PathPaintOptions, RectDrawOptions, ShapeDrawOptions, TextDrawOptions, TransparencyGroupOptions](backend.md)
* [RenderTransferFunction](device.md)
* [RenderFormField](shapes.md)
* [StructureTag](tags.md)
* [BlendMode, OverprintMode, RenderingIntent](tree.md)
