---
type: reference
title: "PDF export and options"
description: "Render bytes, configure metadata, forms and profiles, and distinguish signing from rendering."
package_version: "1.4.0"
---

# PDF export and options

Use `renderToPdf(doc, { fonts })` for synchronous `Uint8Array` output. The [invoice](../start/program.md) writes bytes directly. For explicit backend control use a new backend per document.

```ts
import { PdfBackend, render, type Font, type RenderDocument } from 'tsreport-core'

export function exportPdf(doc: RenderDocument, fonts: Record<string, Font>) {
  const backend = new PdfBackend({
    fonts, pdfVersion: '1.7', metadata: { title: 'Orders', author: 'Sales' },
  })
  render(doc, backend)
  return backend.toUint8Array()
}
```

* `PdfBackendOptions.fonts` is required. Match the [layout IDs](../fonts/setup.md). `images` adds or replaces [image data](../elements/images.md). `pageOptions` is an array in final page order. `pageOptions: [{ thumbnailImageId: 'thumb' }]` sets the first page thumbnail by image ID. `render` handles document and page lifecycle, bookmarks, anchors and document images.
* `pdfVersion` accepts 1.4, 1.5, 1.6, 1.7 or 2.0 as strings. For archival output choose `pdfaConformance` from `PDF/A-1b`, `PDF/A-2b`, `PDF/A-3b`. For `pdfxConformance: "PDF/X-1a"` the backend generates a reference CMYK profile when omitted. For a specific printing condition set `pdfxOutputProfile` with ICC v2 CMYK output (`prtr`) `data` and a nonempty `outputConditionIdentifier`. See [profile restrictions](../reference/pdf/pages.md). PDF 2.0 features can raise the requested header version. Keep conformance errors visible. Validate the exported file against the requested profile before claiming compliance.
* For password-based output use `encryption` with `method`, `userPassword`, `ownerPassword` and optional `permissions`. Pass passwords at runtime. Check the protected result with `getPdfPageCount(bytes, { password })`. Keep archival and encrypted deliverables separate.
* [Interactive fields](../elements/special.md) are defined in the template. Inspect with `input.importFormFields()` on an open importer and close it in `finally`. For signing start with unencrypted, non-linearized PDF bytes and use `signPdf({ pdf, privateKeyDer, certDer, signingTime: new Date() })` after all merges and edits. Inspect the signed bytes with `verifyPdfSignatures(bytes)`. Require an entry for the expected signature. Check the expected field, `digestValid`, `signatureValid`, `coversWholeDocument` and `modifiedAfterSigning`. Establish certificate trust separately.
* For missing content inspect [the render tree](../verify/checks.md) first. To concatenate existing bytes see [combination choices](books.md).

## API reference

[Encryption](../reference/signatures/encryption.md) · [Signing and verification](../reference/signatures/sign.md)

* [PDF backend and output settings](../reference/render/pdf.md)
* [Page options, labels, separations and conformance](../reference/pdf/pages.md)
