---
type: reference
title: "FDF and XFA data exchange"
description: "parseFdf, writeFdf, validatePdfXfa and decodePdfXfaXml."
package_version: "1.1.0"
---

# FDF and XFA data exchange

Write standalone FDF with a catalog Map containing the FDF dictionary. Validate the PdfXfa object separately from decoding individual XML packet bytes.

[`tsreport-core`](../lookup.md) · [Inspect forms, add annotations and apply redactions](../../advanced/forms.md)

## Runtime exports

### decodePdfXfaXml

```text
// Decodes the XML encodings admitted at the PDF/XFA boundary.
function decodePdfXfaXml(data: Uint8Array): string;
```

### validatePdfXfa

```text
// Validates the XDP document assembled from the PDF /XFA representation.
function validatePdfXfa(xfa: PdfXfa): void;
```

### parseFdf

```text
// Parse a standalone FDF file without treating it as a PDF document.
function parseFdf(bytes: Uint8Array): FdfDocument;
```

### writeFdf

```text
// Write a standalone FDF file, optionally including its non-required xref table.
function writeFdf(options: FdfWriteOptions): Uint8Array;
```

### FdfDocument

```text
class FdfDocument {
  readonly headerVersion = "1.2";
  readonly trailer: PdfDict;
  readonly root: PdfRef;
  readonly catalog: PdfDict;
  readonly fdf: PdfDict;
  readonly objects: ReadonlyMap<number, PdfValue>;
  constructor(trailer: PdfDict, root: PdfRef, catalog: PdfDict, fdf: PdfDict, objects: Map<number, PdfValue>);
  resolve(value: PdfValue): PdfValue;
}
```

## Type-only exports

### PdfXfa

```text
type PdfXfa = PdfXfaDocument | PdfXfaPacketArray;
```

### PdfXfaDocument

```text
// Complete XDP document stored in a single AcroForm /XFA stream.
interface PdfXfaDocument {
  kind: 'document';
  data: Uint8Array;
}
```

### PdfXfaPacket

```text
// One named packet in an AcroForm /XFA packet array.
interface PdfXfaPacket {
  name: string;
  data: Uint8Array;
}
```

### PdfXfaPacketArray

```text
// Packetized XDP document stored as alternating packet names and streams.
interface PdfXfaPacketArray {
  kind: 'packets';
  packets: PdfXfaPacket[];
}
```

### FdfWriteOptions

```text
interface FdfWriteOptions {
  catalog: PdfDict;
  objects?: ReadonlyMap<number, PdfValue>;
  rootObjectNumber?: number;
  includeXref?: boolean;
}
```

## Referenced contracts

* [PdfDict, PdfRef, PdfValue](objects.md)
