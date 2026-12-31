---
type: recipe
title: "Inspect forms, add annotations and apply redactions"
description: "Distinguish typed fields, widgets, annotations, standalone FDF and XFA packets."
package_version: "1.4.0"
---

# Inspect forms, add annotations and apply redactions

* Define [formField elements](../elements/special.md) before layout. `PdfImporter.open(bytes).importFormFields()` returns fields and widgets. Check qualified field names, values, widget page and flags. A visible annotation appearance alone does not establish an editable control.
* To add a note, pass `annotations: [{ subtype: 'Text', pageIndex: 0, x: 20, y: 20, width: 18, height: 18, contents: 'Review' }]` to `renderToPdf` alongside fonts. [Annotation rectangles](../reference/pdf/annotations.md) use top-left report coordinates. Verify `importAnnotations(0)`. Check media, actions and appearance data separately.
* To apply existing Redact annotations use [applyPdfRedactions](../reference/pdf/edit.md) on a copy. `annotationNames` selects /NM values. Omission applies all Redact annotations. Provide missing fonts and required output settings. Verify the rebuilt PDF by inspecting extracted text, images, remaining objects and the rendered region. An overlay or unapplied mark leaves the source data present.
* For [FDF](../reference/pdf/forms.md), pass a catalog Map containing an FDF dictionary. Reopen with `parseFdf`. For XFA call `reader.importXfa()` on the opened PdfImporter. If present, pass the resulting PdfXfa to `validatePdfXfa` and the packet bytes to `decodePdfXfaXml`.

```ts
import { writeFdf, parseFdf, type PdfDict } from 'tsreport-core'

const fdf: PdfDict = new Map([['Fields', []]])
const catalog: PdfDict = new Map([['FDF', fdf]])
const result = parseFdf(writeFdf({ catalog }))
if (!Array.isArray(result.fdf.get('Fields'))) throw new Error('Missing fields')
```

[Applying redactions](../reference/pdf/edit.md#applypdfredactions) rebuilds every page with original text outlined. Check remaining artwork and supply complete fonts for overlay text. Input encryption is not carried over.
