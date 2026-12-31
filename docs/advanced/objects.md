---
type: recipe
title: "Inspect and rewrite existing PDF files"
description: "Read dictionaries and streams, select an editing strategy and check the resulting revision."
package_version: "1.4.0"
---

# Inspect and rewrite existing PDF files

For editable report content start with [importPage](../output/import.md). For indirect objects, page inheritance or revisions use the [parser](../reference/pdf/objects.md). The example takes unencrypted PDF bytes and returns rewritten bytes with the same page count.

```ts
import { parsePdf, collectPdfPages, PdfName, rewritePdfToTraditional } from 'tsreport-core'

export function rewrite(bytes: Uint8Array) {
  const original = parsePdf(bytes)
  const kind = original.resolve(original.getCatalog().get('Type') ?? null)
  if (!(kind instanceof PdfName) || kind.name !== 'Catalog') throw new Error('Missing catalog')
  const pages = collectPdfPages(original)
  const result = rewritePdfToTraditional(bytes)
  if (collectPdfPages(parsePdf(result)).length !== pages.length) throw new Error('Page count changed')
  return result
}
```

* A `PdfDict` is a Map keyed without a leading slash. Resolve `PdfRef` using the owning `PdfDocument`. Decode `PdfStream` using `doc.decodeStream(stream)`. Convert PDF text with `pdfStringToText` or `decodePdfTextStringBytes`. `parsePdfObject` parses a single serialized value. It has no document context to dereference it.
* `collectPdfPages` exposes inherited resources, boxes and rotation. Use `getXrefSections`, `hasXrefStreams` and `hasObjectStreams` to inspect storage. `mergePdfFiles` accepts ordered inputs and an optional password or per-input passwords.
* [appendIncrementalUpdate](../reference/pdf/edit.md) takes serialized bodies without object headers. Reuse the object number and generation for a replacement. Account for trailer references. It preserves earlier bytes, including superseded data. Inspect the last revision after reopening.
* `rewritePdfToTraditional` rewrites storage. `linearizePdf` rearranges for progressive loading. Apply whole-file transforms before [signing](signatures.md). Use [redaction](forms.md) for applying removal annotations. Validate page count, the edited objects and visual output after any rewrite.

Full rewrites do not preserve input encryption or existing signature coverage. For [signing](signatures.md) finish rewrites first and keep the input unencrypted and non-linearized.
