---
type: recipe
title: "Preview PDF bytes or render Canvas, PNG and SVG"
description: "Select PdfCanvasViewer, CanvasBackend, renderPageToPng or SvgBackend by input and completion condition."
package_version: "1.4.0"
---

# Preview PDF bytes or render Canvas, PNG and SVG

Browser. Use zero-based page indices. Choose by input and completion condition.

| Input | Output | Call |
| --- | --- | --- |
| PDF bytes | Painted canvas | `await viewer.render(bytes, index, context, scale, dpr)` |
| RenderPage | Painted canvas | `await CanvasBackend.renderPage(page, context, options)` |
| RenderPage | PNG Blob | `await renderPageToPng(page, options)` |
| RenderPage | Synchronous pass | `renderPage(page, backend)`, redraw after pending images |
| RenderDocument | SVG strings | `render(doc, backend)` then `backend.getPages()` |
| DxfInput (DXF bytes, string or DxfDocument) | Painted canvas or SVG | `renderDxfToPage(dxf, options)` with `CanvasBackend`, or [`dxfToSvg`](../reference/assets/dxf.md) |

## PDF bytes

Build two modules. `image-worker.ts` must be a separate worker entry with this side-effect import.

```ts
import 'tsreport-core/pdf-image-worker'
```

Keep the handler in the production bundle. If the app restricts `sideEffects`, include its local worker entry. An empty worker can load and never respond.

`viewer.ts` requires a bundler that resolves module workers. Supply a File and an HTML canvas 2D context.

```ts
import { PdfCanvasViewer } from 'tsreport-core/browser'

export async function showPages(file: File, indices: number[], context: CanvasRenderingContext2D) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const viewer = new PdfCanvasViewer(
    () => new Worker(new URL('./image-worker.ts', import.meta.url), { type: 'module' }),
  )
  try {
    for (const index of indices) {
      await viewer.render(bytes, index, context, 2, 1)
    }
  } finally {
    viewer.close()
  }
}
```

* This example leaves the last page on the canvas. For navigation keep one viewer open, serialize renders and close after the final request settles. Concurrent `render` rejects and `close()` while busy throws.
* Scale defaults to 1 CSS pixel per pt and DPR to the browser ratio. The last complete frame is reused only for equal bytes, index, scale and DPR. Use an sRGB canvas and allow `blob:` images. The caller retains its input bytes.
* The second constructor argument limits workers (positive integer, default 6). Each active worker receives a document copy. To edit content or supply an opening password use [PdfImporter](import.md).

## RenderPage to Canvas or PNG

Reuse `doc` from [createReport](../start/program.md) and the same [font IDs](../fonts/setup.md). Single-page calls need the document images when present. The examples omit the optional `images` key when absent.

```ts
import { CanvasBackend, type Font, type RenderDocument } from 'tsreport-core/browser'

export async function paintPage(doc: RenderDocument, index: number,
    context: CanvasRenderingContext2D, fonts: Record<string, Font>) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  await CanvasBackend.renderPage(page, context, {
    ...(doc.images && { images: doc.images }), fonts, scale: 2, devicePixelRatio: 1,
  })
}
```

Await `paintPage` before reading pixels. Use separate canvases for concurrent calls. Display only the latest result.

```ts
import { renderPageToPng, type Font, type RenderDocument } from 'tsreport-core/browser'

export function pagePng(doc: RenderDocument, index: number, fonts: Record<string, Font>) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  return renderPageToPng(page, {
    ...(doc.images && { images: doc.images }), fonts, scale: 2, devicePixelRatio: 1,
  })
}
```

`await pagePng(doc, 0, fonts)` returns a PNG Blob. A 100 × 100 pt page produces 200 × 200 pixels here. Use a DOM canvas with readable image sources. For static delivery cache by page, scale, DPR, content, resources, options and engine version. Retain the original for editing and other resolutions.

## Synchronous pass and SVG

```ts
import {
  CanvasBackend, SvgBackend, render, renderPage, type Font, type RenderDocument,
} from 'tsreport-core/browser'

export function preview(doc: RenderDocument, fonts: Record<string, Font>,
                        context: CanvasRenderingContext2D, index: number) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  let active = true
  const draw = () => {
    if (!active) return
    renderPage(page, new CanvasBackend(context, {
      fonts, ...(doc.images && { images: doc.images }),
      scale: 1.5, devicePixelRatio: window.devicePixelRatio,
      onImagesReady: draw,
    }))
  }
  draw()
  return () => { active = false }
}

export function svgPages(doc: RenderDocument, fonts: Record<string, Font>) {
  const backend = new SvgBackend({ fonts })
  render(doc, backend)
  return backend.getPages()
}
```

* `preview` returns a cleanup function. Call it before navigating so stale image callbacks cannot repaint the previous page. `renderPage` only runs page lifecycle methods. Use `viewport: { x, y, width, height }` in pt for a tile.
* `svgPages` runs the document lifecycle. Fonts enable glyph outlines. Expect `doc.pages.length` SVG strings.
* Rebuild the document after changing rows, template geometry or measurement fonts. For WebP or AVIF in PDF output see [image preparation](../elements/images.md).

[Canvas options](../reference/render/canvas.md) and [SVG options](../reference/render/svg.md).

Use `getPdfPageCount(bytes)` to size PDF navigation. Target a DOM canvas on the main thread. `renderPageToPng` creates an HTML canvas. Viewer and backend rendering manage pixel dimensions, CSS size and the 2D transform. Do not pre-scale the context. Allow `blob:` in `img-src` when loading blob-backed images. A PDF image worker handles decoding, not the DOM render target.
