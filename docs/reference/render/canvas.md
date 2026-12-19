---
type: reference
title: "Canvas surfaces, cache and viewport"
description: "Pass a 2D drawing context."
package_version: "1.0.1"
---

# Canvas surfaces, cache and viewport

Pass a 2D drawing context. On image readiness redraw the selected page. Supply a shared cache only with a reliable content revision. Clear the image cache when replacing cached image content.

[Usage guide](../../output/preview.md) · [Import rules](../lookup.md)

## Runtime exports

### CanvasBackend

```text
// Canvas 2D backend Pass a CanvasRenderingContext2D to the constructor. Only used in browser environments.
class CanvasBackend implements RenderBackend {
  readonly directSinglePaintGroupOpacity = true;
  static renderPage(page: RenderPage, ctx: unknown, options?: Omit<CanvasBackendOptions, 'onImagesReady'>): Promise<void>;
  constructor(ctx: unknown, options?: CanvasBackendOptions);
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
  beginOverprintObject(): void;
  endOverprintObject(): void;
  setRenderingIntent(intent: RenderingIntent): void;
  setTransparencyParameters(alphaIsShape: boolean | undefined, textKnockout: boolean | undefined): void;
  beginSoftMask(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction): void;
  endSoftMask(): void;
  beginTransparencyGroup(width: number, height: number, options: TransparencyGroupOptions): void;
  endTransparencyGroup(): void;
  beginTransparencyObject(): void;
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
  /** Notifies the owner once after every raster image encountered by this pass has settled. */
  rasterImageSettled(): void;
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
  /** Scaling factor (default: 1.0) */
  scale?: number;
  /** Device pixel ratio (default: globalThis.devicePixelRatio ?? 1) */
  devicePixelRatio?: number;
  /** fontId → Font mapping (when specified, glyph outlines are drawn) */
  fonts?: Record<string, Font>;
  /** Image resources (imageId → base64/data URI string or binary) */
  images?: Record<string, string | Uint8Array>;
  /** Page background color (null for no background fill, default: '#FFFFFF') */
  background?: string | null;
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
  /** Explicit-revision cache shared across CanvasBackend instances. */
  renderCache?: CanvasRenderCache;
}
```

## Referenced definitions (no direct import)

### CanvasLike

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
