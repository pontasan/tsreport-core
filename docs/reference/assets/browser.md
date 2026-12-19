---
type: reference
title: "Browser image preparation"
description: "Import these three names from tsreport-core/browser."
package_version: "1.0.3"
---

# Browser image preparation

Import these three names from tsreport-core/browser. Await preparation before rendering. Preserve the returned image byte identities and use the paired decoder.

[Usage guide](../../elements/images.md) · [Import rules](../lookup.md)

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
