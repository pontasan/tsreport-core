---
type: recipe
title: "Resolve and scale images"
description: "Bind bytes by ID, handle missing assets and prepare WebP or AVIF for PDF."
package_version: "1.4.0"
---

# Resolve and scale images

Insert this `ImageDef` in `bands.details[0].elements[]` with height 36 and `rows: [{}]`. Pass `{ resources: { images: { logo: logoBytes } } }` as argument three to `createReport`. For a 2:1 image expect a centered 72 × 36 pt image at x=12.

```json
{
  "type": "image", "x": 0, "y": 0, "width": 96, "height": 36,
  "source": "logo", "scaleMode": "retainShape", "hAlign": "center", "vAlign": "middle", "onError": "error"
}
```

* Choose `retainShape` (default) to preserve proportions, `fillFrame` to fill both dimensions, `clip` to crop or `realSize` for intrinsic size. Provide `resources.imageSizes[id]` or `resolveImageSize(id)` with `{ width, height }` for sizing. These four modes fill the frame when intrinsic dimensions are unknown or nonpositive.
* `scaleMode: "cover"` (added in 1.1.0) preserves proportions and fills the frame by clipping excess image area. Crop alignment uses `hAlign` and `vAlign` in the displayed orientation, defaulting to left and top. In the example above, change only the mode to `cover`. A centered 96 × 48 pt image loses 6 pt at the top and bottom. Supply positive intrinsic dimensions or a readable image header. Missing, nonfinite or nonpositive intrinsic dimensions throw. An explicit `affineTransform` controls placement directly and bypasses scaling.
* Set `sourceRect` (added in 1.1.0) to select part of an image before scaling. The original top left is (0, 0), the bottom right is (1, 1). Use finite coordinates and positive finite dimensions. Outside portions stay empty. Combine with any scale mode. The selection rotates clockwise before fitting, so horizontal and vertical alignment refer to the displayed result. All modes except `fillFrame` require positive finite intrinsic dimensions with this option. Combining the selection with `affineTransform` throws.
* For a 400 × 200 image use `"sourceRect": { "x": 0.25, "y": 0, "width": 0.5, "height": 1 }` with the example above. The center square occupies 36 × 36 pt starting at x=30. The renderer clips the original image. The PDF can still contain the entire asset. Remove sensitive pixels from the input before export.
* `sourceExpression` takes precedence over literal `source` unless it returns null or undefined. Returning `Uint8Array` creates an image ID. For IDs the engine checks registered images, data URIs and then a synchronous `resources.resolveImage(ref)` returning bytes, a string or `null`.
* A map or resolver disables built-in file lookup. With neither, Node resolves relative files for `createReportFromFile` or an explicit `workingDirectory` or `resources.fileRoot`. Other bare IDs can pass through unresolved. Fetch remote bytes before PDF export.
* For a missing source or failed lookup, `onError` defaults to `icon`. Use `error` to throw or `blank` to omit. [Root violations](../start/file.md) throw.
* `lazy: true` evaluates the source expression in the current row and reserves the box during layout. The first read of `doc.images` or any `page.children` resolves pending resources synchronously for the document. Rendering or combining reports can trigger this read. Keep resolvers available and handle errors at that point.
* Use `RenderImage.imageId` unchanged as the key into `doc.images`. The engine can isolate child paths. When supplying bytes at PDF render time, `renderToPdf(doc, { fonts, images })` gives explicit entries precedence. Pass images during layout if intrinsic size matters.
* PDF uses JPEG directly and decodes PNG internally. SVG and DXF (ASCII or binary) bytes in `images` are detected as `'svg'` and `'dxf'` and rendered directly as vectors across PDF, Canvas, SVG and DXF backends without rasterization (`getImageDimensions` returns intrinsic `pt` dimensions for DXF and `null` for SVG). For WebP or AVIF on Node.js install optional `sharp` and pass `rasterImageDecoder: createNodeExternalRasterImageDecoder()` from `tsreport-core/node`. In a browser prepare referenced resources before synchronous PDF generation.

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
* [Read, edit, render and convert DXF drawings](../reference/assets/dxf.md)

For `preflight(doc)` supply the image bytes during layout via `createReport(template, data, { resources: { images } })`. Images supplied only at export cannot satisfy the earlier `missing-image` check.
