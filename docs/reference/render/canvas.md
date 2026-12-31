---
type: reference
title: "Canvas surfaces, cache and viewport"
description: "CanvasBackend.renderPage, PdfCanvasViewer, renderPageToPng and CanvasRenderCache."
package_version: "1.4.0"
---

# Canvas surfaces, cache and viewport

Await CanvasBackend.renderPage for a RenderPage or viewer.render for PDF bytes. The viewer requires a separate tsreport-core/pdf-image-worker entry. Supply renderCache with a stable page.cacheKey and updated page.revision.

[`tsreport-core/browser`](../lookup.md) · [Preview PDF bytes or render Canvas, PNG and SVG](../../output/preview.md)

## Runtime exports

### renderPageToPng (browser only)

```text
// Produce a lossless, fixed-resolution browser preview for static delivery.
function renderPageToPng(page: RenderPage, options?: Omit<CanvasBackendOptions, 'onImagesReady'>): Promise<Blob>;
```

### PdfCanvasViewer (browser only)

```text
// Reuse the worker pool and the last complete frame across sequential page requests.
class PdfCanvasViewer {
  constructor(createWorker: () => Worker, count?: number);
  render(bytes: Uint8Array, index: number, ctx: CanvasRenderingContext2D, scale?: number, dpr?: number): Promise<void>; // Draw a zero-based page. The input remains owned by the caller.
  close(): void; // Release worker documents, the source buffer and cached pixels.
}
```

### CanvasBackend

```text
// Pass a CanvasRenderingContext2D as ctx.
class CanvasBackend implements RenderBackend {
  readonly directSinglePaintGroupOpacity = true;
  constructor(ctx: unknown, options?: CanvasBackendOptions);
  static renderPage(page: RenderPage, ctx: unknown, options?: Omit<CanvasBackendOptions, 'onImagesReady'>): Promise<void>;
  beginDocument(): void;
  endDocument(): void;
  beginPage(width: number, height: number, options?: {
    transparencyGroup?: RenderPageTransparencyGroup;
  }): void;
  endPage(): void;
  beginContentGroup(node: RenderNode, index: number, page: RenderPage): boolean | void;
  endContentGroup(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  clip(x: number, y: number, width: number, height: number): void;
  clipPath(commands: Uint8Array, coords: Float32Array, fillRule?: 'nonzero' | 'evenodd'): void;
  rotate(angle: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  setOpacity(opacity: number): void;
  setBlendMode(mode: BlendMode): void;
  setOverprint(fill: boolean, stroke: boolean, mode: OverprintMode): void;
  beginOverprintObject(node?: RenderNode): void;
  endOverprintObject(): void;
  setRenderingIntent(intent: RenderingIntent): void;
  setTransparencyParameters(alphaIsShape: boolean | undefined, textKnockout: boolean | undefined): void;
  beginSoftMask(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction): void;
  endSoftMask(): void;
  beginTransparencyGroup(width: number, height: number, options: TransparencyGroupOptions, children?: readonly RenderNode[]): void;
  endTransparencyGroup(): void;
  beginTransparencyObject(node?: RenderNode): void;
  endTransparencyObject(): void;
  beginDeviceParams(params: RenderDeviceParams): void;
  endDeviceParams(): void;
  drawText(x: number, y: number, text: string, fontId: string, fontSize: number, color: string, options?: TextDrawOptions): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, lineWidth: number, color: string, dash?: number[]): void;
  drawFormField(x: number, y: number, width: number, height: number, field: RenderFormField): void;
  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void;
  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void;
  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void;
  drawPathData(d: string, transform: [number, number, number, number, number, number], options?: ShapeDrawOptions): boolean;
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, options?: ImageDrawOptions): void;
  drawSvg(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImageData(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void;
  drawImageAffine(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageDataAffine(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void;
  rasterImageSettled(): void; // Notifies the owner once after every raster image encountered by this pass has settled.
  setImages(images: Record<string, string | Uint8Array>): void;
}
```

### CanvasRenderCache

```text
// Bounded LRU storage for explicit-revision Canvas content layers.
class CanvasRenderCache {
  constructor(maxBytes?: number);
  get(key: string, revision: number, width: number, height: number, scale: number, dpr: number): CanvasLike | undefined;
  set(key: string, revision: number, canvas: CanvasLike, scale: number, dpr: number): void;
  clear(): void;
}
```

### clearCanvasImageCache

```text
// Clears the shared raster image cache (releases loaded image elements).
function clearCanvasImageCache(): void;
```

## Type-only exports

### CanvasBackendOptions

```text
interface CanvasBackendOptions {
  scale?: number; // Scaling factor (default: 1.0)
  devicePixelRatio?: number; // Device pixel ratio (default: globalThis.devicePixelRatio ?? 1)
  fonts?: Record<string, Font>; // fontId → Font mapping (when specified, glyph outlines are drawn)
  images?: Record<string, string | Uint8Array>; // Image resources (imageId → base64/data URI string or binary)
  background?: string | null; // Page background color (null for no background fill, default: '#FFFFFF')
  viewport?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** CMYK output profile used by overprint and separation preview. */
  printOutputProfile?: {
    data: Uint8Array;
    renderingIntent?: IccRenderingIntent;
  };
  hinting?: boolean;
  onImagesReady?: () => void;
  renderCache?: CanvasRenderCache; // Explicit-revision cache shared across CanvasBackend instances.
}
```

## Referenced definitions (no direct import)

### CanvasLike (local to CanvasRenderCache)

```text
// Minimal offscreen canvas shape used for group compositing.
interface CanvasLike {
  width: number;
  height: number;
  getContext(id: '2d'): any;
  ownerDocument?: {
    createElement(tag: string): any;
  };
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [ImageDrawOptions, PathPaintOptions, RectDrawOptions, ShapeDrawOptions, TextDrawOptions, TransparencyGroupOptions](backend.md)
* [IccRenderingIntent](color.md)
* [RenderDeviceParams, RenderTransferFunction](device.md)
* [RenderFormField](shapes.md)
* [BlendMode, OverprintMode, RenderNode, RenderPage, RenderPageTransparencyGroup, RenderingIntent](tree.md)

For [browser preview](../../output/preview.md) use an HTML canvas and its 2D context. Rendering sets the backing dimensions, CSS size and transform. Image loading can use `Image` and blob URLs. Worker `OffscreenCanvas` is not a general substitute for these DOM APIs.
