---
type: reference
title: "FDF and XFA data exchange"
description: "Use parseFdf for standalone form data."
package_version: "1.0.3"
---

# FDF and XFA data exchange

Use parseFdf for standalone form data. Supply a catalog containing the FDF entry to writeFdf. For XFA decode packet XML and validate the packet representation separately.

[Usage guide](../../advanced/forms.md) · [Import rules](../lookup.md)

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
