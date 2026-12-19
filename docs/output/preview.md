---
type: recipe
title: "Preview a page or export SVG"
description: "Reuse a RenderDocument in CanvasBackend and SvgBackend without recalculating layout."
package_version: "1.0.3"
---

# Preview a page or export SVG

Build `doc` once with `createReport` and [registered fonts](../fonts/setup.md). Fetch template data, font buffers and images before layout. Use zero-based page indices.

```ts
import {
  CanvasBackend, SvgBackend, render, renderPage, type Font, type RenderDocument,
} from 'tsreport-core/browser'

export function preview(doc: RenderDocument, fonts: Record<string, Font>,
                        context: CanvasRenderingContext2D, index: number) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  const draw = () => {
    renderPage(page, new CanvasBackend(context, {
      fonts, images: doc.images, scale: 1.5, devicePixelRatio: window.devicePixelRatio,
      onImagesReady: draw,
    }))
  }
  draw()
}

export function svgPages(doc: RenderDocument, fonts: Record<string, Font>) {
  const backend = new SvgBackend({ fonts })
  render(doc, backend)
  return backend.getPages()
}
```

* `renderPage` runs page begin/end only. Pass images explicitly. `onImagesReady` requests a redraw after asynchronous image loading. When navigating, redraw only the currently selected page. `scale` changes display pixels per pt. `devicePixelRatio` sets backing resolution. For a tile specify `viewport: { x, y, width, height }` in page units.
* `render` runs the document lifecycle. `getPages()` returns one SVG string per page. Providing fonts draws glyph outlines. Verify the array length equals `doc.pages.length`.
* Zoom and page navigation reuse `doc`. Rebuild after changing rows, template geometry or measurement fonts. For browser PDF with WebP or AVIF see [image preparation](../elements/images.md).

## Render an image-heavy page

Use `CanvasBackend.renderPage` to load embedded raster images concurrently before drawing. The promise resolves after painting. In a browser, allow `blob:` in the image policy for these local resources. Use a separate canvas for each concurrent request and display only the latest result when navigating.

```ts
import { CanvasBackend, type Font, type RenderDocument } from 'tsreport-core/browser'

export async function paintPage(doc: RenderDocument, index: number,
    context: CanvasRenderingContext2D, fonts: Record<string, Font>) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  await CanvasBackend.renderPage(page, context, {
    images: doc.images, fonts, scale: 2, devicePixelRatio: 1,
  })
}
```

## Display PDF bytes directly

Use one `PdfCanvasViewer` per sequential page stream. Supply a dedicated worker factory so the application controls module URLs and the worker policy. Include this import in a separate worker entry file, for example `image-worker.ts`.

```ts
import 'tsreport-core/pdf-image-worker'
```

Build the worker from the application package. If the application declares `sideEffects`, include its local worker entry in the list of files with side effects. This import installs a message handler and has no named exports. Check that the production worker bundle contains the handler. An empty bundle can load successfully while the viewer waits for a response.

In the browser entry, load the PDF into a byte array and render the requested zero-based page. The following example uses a bundler that resolves module workers.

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

The same canvas shows the last page in the sequence. For interactive navigation keep the viewer until the view closes. A concurrent render on the same viewer rejects.

The last two arguments are pixels per point and device pixel ratio. Defaults are 1 and the browser device pixel ratio. Use a standard sRGB 2D canvas and allow local blob images. The promise resolves after painting and capturing the completed frame. Identical bytes, page index, scale and device ratio reuse only that frame. Page or scale changes rerun layout and painting. The input array stays with the caller. Await each render before drawing again or closing the viewer.

Workers are created on demand. The optional second constructor argument is a positive integer that limits the pool (default 6). Each participating worker receives its own copy of the document bytes, so account for document size and decoded images when choosing concurrency. The viewer is for display. Use `PdfImporter` for editing or PDF export.

## Publish a static catalog

Generate a PNG once per page and resolution during publication. The browser reading the catalog can display the resulting URL in an ordinary image element. This removes PDF import and layout from navigation.

```ts
import { renderPageToPng, type Font, type RenderDocument } from 'tsreport-core/browser'

export function pagePng(doc: RenderDocument, index: number, fonts: Record<string, Font>) {
  const page = doc.pages[index]
  if (!page) throw new RangeError(String(index))
  return renderPageToPng(page, { images: doc.images, fonts, scale: 2, devicePixelRatio: 1 })
}
```

Await `pagePng` in a browser with DOM Canvas support. The result is a PNG `Blob`. Store the blob with a revision that covers the document, image and font resources, rendering options and engine version. Regenerate it when any input changes. Use the same device dimensions for exact pixel comparison. Keep the source document for text selection, links, editing, PDF output and zoom levels that require a different resolution. Cross-origin images must be readable by the canvas to export pixels.

## API reference

* [Canvas surfaces, cache and viewport](../reference/render/canvas.md)
* [SVG page backend](../reference/render/svg.md)
