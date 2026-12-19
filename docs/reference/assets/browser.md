---
type: reference
title: "Browser image preparation"
description: "prepareBrowserPdfImageResources for PDF export with WebP or AVIF."
package_version: "1.0.4"
---

# Browser image preparation

Await preparation with the final PDF options. Keep the returned images and rasterImageDecoder together. Replacing byte arrays breaks identity-based lookup.

[`tsreport-core/browser`](../lookup.md) · [Resolve and scale images](../../elements/images.md)

## Runtime exports

### prepareBrowserPdfImageResources

```text
function prepareBrowserPdfImageResources(document: RenderDocument, options?: BrowserPdfImagePreparationOptions): Promise<BrowserPdfImageResources>;
```

## Type-only exports

### BrowserPdfImageResources

```text
interface BrowserPdfImageResources {
  images: Record<string, string | Uint8Array>;
  rasterImageDecoder: RasterImageDecoder;
}
```

### BrowserPdfImagePreparationOptions

```text
type BrowserPdfImagePreparationOptions = Pick<PdfBackendOptions, 'images' | 'catalog' | 'collection' | 'pageOptions'>;
```

## Referenced contracts

* [RasterImageDecoder](modern.md)
* [PdfBackendOptions](../render/pdf.md)
* [RenderDocument](../render/tree.md)
