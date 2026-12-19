---
type: recipe
title: "Resolve and scale images"
description: "Bind bytes by ID, handle missing assets and prepare WebP or AVIF for PDF."
package_version: "1.0.4"
---

# Resolve and scale images

Insert this `ImageDef` in `bands.details[0].elements[]` with height 36 and `rows: [{}]`. Pass `{ resources: { images: { logo: logoBytes } } }` as argument three to `createReport`. For a 2:1 image expect a centered 72 × 36 pt image at x=12.

```json
{
  "type": "image", "x": 0, "y": 0, "width": 96, "height": 36,
  "source": "logo", "scaleMode": "retainShape", "hAlign": "center", "vAlign": "middle", "onError": "error"
}
```

* Choose `retainShape` (default) to preserve proportions, `fillFrame` to fill both dimensions, `clip` to crop or `realSize` for intrinsic size. Provide `resources.imageSizes[id]` or `resolveImageSize(id)` with `{ width, height }` for sizing. Unknown or nonpositive dimensions fill the frame.
* `sourceExpression` takes precedence over literal `source` unless it returns null or undefined. Returning `Uint8Array` creates an image ID. For IDs the engine checks registered images, data URIs and then a synchronous `resources.resolveImage(ref)` returning bytes, a string or `null`.
* A map or resolver disables built-in file lookup. With neither, Node resolves relative files for `createReportFromFile` or an explicit `workingDirectory` or `resources.fileRoot`. Other bare IDs can pass through unresolved. Fetch remote bytes before PDF export.
* For a missing source or failed lookup, `onError` defaults to `icon`. Use `error` to throw or `blank` to omit. [Root violations](../start/file.md) throw.
* `lazy: true` evaluates the source expression in the current row and reserves the box during layout. The first read of `doc.images` or any `page.children` resolves pending resources synchronously for the document. Rendering or combining reports can trigger this read. Keep resolvers available and handle errors at that point.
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
