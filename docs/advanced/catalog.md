---
type: recipe
title: "Build document navigation, metadata and logical structure"
description: "Connect catalog options, attachments, layers, tagged content and imported metadata."
package_version: "1.4.0"
---

# Build document navigation, metadata and logical structure

Pass [PdfBackendOptions](../reference/render/pdf.md) to `renderToPdf`. The example embeds JSON bytes and checks that the reopened PDF contains one attachment. Keep final page order stable before assigning destinations, page labels, article beads and document parts.

```ts
import { PdfImporter, renderToPdf, type Font, type RenderDocument } from 'tsreport-core'

export function attach(doc: RenderDocument, fonts: Record<string, Font>, data: Uint8Array) {
  const bytes = renderToPdf(doc, {
    fonts, metadata: { title: 'Order' },
    embeddedFiles: [{ name: 'order.json', mimeType: 'application/json', data }],
  })
  const reader = PdfImporter.open(bytes)
  try {
    if (reader.importEmbeddedFiles().length !== 1) throw new Error('Expected one attachment')
    return bytes
  } finally {
    reader.close()
  }
}
```

* [Catalog](../reference/pdf/catalog.md) navigation includes page mode, layout, viewer preferences, open action and destination trees. Call `reader.importCatalogModel()`, `reader.importNamedDestinations()` and `reader.importOutlines()`. For URL parameters use [parsePdfFragmentIdentifier](../reference/pdf/fragments.md), then `reader.resolveFragmentIdentifier(value)` against the real file. Serialization omits the leading hash.
* Match [collection](../reference/pdf/attachments.md) field keys, folder relationships and embedded file names. Check `importCollection` and `importAssociatedFiles` separately. Preserve Web Capture resource relationships and document part hierarchy when required. Never execute imported [actions](../reference/template/actions.md).
* For [XMP](../reference/pdf/metadata.md) call `buildPdfXmpPacket(fields)`, `parsePdfXmpPacket(xmpBytes)` on the XMP packet only and `validatePdfXmpSynchronization(fields, parsed)`. For complete PDF bytes, call `reader.importXmpMetadata()` on an open importer. Use matching dates, title and author. For developer extensions validate names, required version and the extension dictionary.
* For a simple [layer](../reference/template/layers.md) set `optionalContent: { name: 'Notes', visible: true, print: false }` on an element. Preserve imported configurations and membership expressions for complex layers. Test both view and print states.
* For [tagged output](../reference/render/tags.md) set `doc.tagged = true`, `doc.lang` and meaningful `tag.role` on render nodes. Set `tag.alt` for informative figures, `actualText` for replacement text and `roleMap` for custom roles. Check `importStructureModel()` and `importMarkedContentArtifacts()`. For pronunciation data parse lexicon bytes and resolve the grapheme and language. Verify structure order independently of paint order.
