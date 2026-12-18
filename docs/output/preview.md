---
type: recipe
title: "Preview a page or export SVG"
description: "Reuse a RenderDocument in CanvasBackend and SvgBackend without recalculating layout."
package_version: "1.0.1"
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

## API reference

* [Canvas surfaces, cache and viewport](../reference/render/canvas.md)
* [SVG page backend](../reference/render/svg.md)
