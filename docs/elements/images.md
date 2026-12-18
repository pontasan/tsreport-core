---
type: recipe
title: "Resolve and scale images"
description: "Bind bytes by ID, handle missing assets and prepare WebP or AVIF for PDF."
package_version: "1.0.1"
---

# Resolve and scale images

Use `source` for a literal ID, `sourceExpression` for a dynamic reference, data URI or `Uint8Array`. For this element pass `{ fontMap, resources: { images: { logo: logoBytes } } }` to `createReport`.

```json
{
  "type": "image", "x": 0, "y": 0, "width": 96, "height": 36,
  "source": "logo", "scaleMode": "retainShape", "hAlign": "center", "vAlign": "middle", "onError": "error"
}
```

* Choose `retainShape` to preserve proportions, `fillFrame` to fill both dimensions, `clip` to crop or `realSize` for intrinsic size. Provide `resources.imageSizes[id]` or `resolveImageSize(id)` with `{ width, height }` for sizing. `getImageDimensions(bytes)` can return `null`.
* `resources.resolveImage(ref)` is synchronous and returns bytes, a string or `null`. Fetch remote bytes before layout. `lazy` is unused in 1.0.1. Choose `onError` deliberately (error, blank or icon). [File root violations](../start/file.md) always throw.
* Use `RenderImage.imageId` unchanged as the key into `doc.images`. The engine can isolate child paths. When supplying bytes at PDF render time, `renderToPdf(doc, { fonts, images })` gives explicit entries precedence. Pass images during layout if intrinsic size matters.
* PDF uses JPEG directly and decodes PNG internally. For WebP or AVIF on Node.js install optional `sharp` and pass `rasterImageDecoder: createNodeExternalRasterImageDecoder()` from `tsreport-core/node`. In a browser prepare referenced resources before synchronous PDF generation.

```ts
import {
  prepareBrowserPdfImageResources, renderToPdf, type PdfBackendOptions, type RenderDocument,
} from 'tsreport-core/browser'

export async function browserPdf(doc: RenderDocument, options: PdfBackendOptions) {
  const { images, rasterImageDecoder } = await prepareBrowserPdfImageResources(doc, options)
  return renderToPdf({ ...doc, images }, { ...options, images, rasterImageDecoder })
}
```

Use the same `pageOptions`, `catalog` and `collection` in both steps so referenced thumbnails are included. Pass `doc.images` explicitly for a [single-page preview](../output/preview.md).

## API reference

* [Shapes, frames, images and imported vectors](../reference/template/graphics.md)
* [Browser image preparation](../reference/assets/browser.md)
