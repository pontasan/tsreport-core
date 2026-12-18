---
type: reference
title: "Parse objects, resolve page trees and merge files"
description: "Use parsePdf for a complete file and parsePdfObject for one serialized value."
package_version: "1.0.1"
---

# Parse objects, resolve page trees and merge files

Use parsePdf for a complete file and parsePdfObject for one serialized value. Resolve indirect references through the owning document. Keep PDF names distinct from encoded strings.

[Usage guide](../../advanced/objects.md) · [Import rules](../lookup.md)

## Runtime exports

### parsePdf

```text
// Parse a PDF binary
function parsePdf(bytes: Uint8Array, options?: PdfParseOptions): PdfDocument;
```

### parsePdfObject

```text
// Parse exactly one direct PDF object followed only by whitespace or comments.
function parsePdfObject(bytes: Uint8Array): PdfValue;
```

### PdfDocument

```text
class PdfDocument {
  /** Version declared by the file header before any catalog /Version override. */
  readonly headerVersion: string;
  /** Trailer dictionary of the newest (first) xref section */
  readonly trailer: PdfDict;
  /** Parse a PDF binary */
  static parse(bytes: Uint8Array, options?: PdfParseOptions): PdfDocument;
  /** Resolve an indirect reference (any other value is returned as-is) */
  resolve(value: PdfValue): PdfValue;
  /** Get an object by object number (free/undefined yields null) */
  getObject(num: number, generation?: number): PdfValue;
  /** Return the active cross-reference generation, including a free entry's next generation. */
  getObjectGeneration(num: number): number | null;
  /** Return every active in-use indirect object reference in object-number order. */
  getObjectReferences(): PdfRef[];
  /** Return physical-file lexical deviations that PDF/A makes non-conforming. */
  getPdfALexicalViolations(): readonly string[];
  /** Return physical-file lexical deviations specific to ISO 19005-1. */
  getPdfA1LexicalViolations(): readonly string[];
  /** Return the parsed xref-section trailers in newest-to-oldest chain order. */
  getXrefSections(): ReadonlyArray<{
      offset: number;
      trailer: PdfDict;
  }>;
  /** Whether any primary or hybrid cross-reference section is a stream. */
  hasXrefStreams(): boolean;
  /** Whether the active cross-reference map addresses any compressed object. */
  hasObjectStreams(): boolean;
  /** Whether the active cross-reference entry marks this object number free. */
  isObjectFree(num: number): boolean;
  /** Return the next object number stored in a free cross-reference entry. */
  getFreeObjectNext(num: number): number | null;
  /** Get the catalog (Document Catalog) */
  getCatalog(): PdfDict;
  /** Apply the stream's filters and return the decoded data */
  decodeStream(stream: PdfStream): Uint8Array;
  decryptStringBytes(objNum: number, genNum: number, data: Uint8Array, decrypt: boolean): Uint8Array;
}
```

### PdfName

```text
// PDF name object (/Name)
class PdfName {
  readonly name: string;
  constructor(name: string);
}
```

### PdfString

```text
// PDF string object (both literal and hex are held as raw byte sequences)
class PdfString {
  readonly bytes: Uint8Array;
  /** Whether the source token used hexadecimal-string syntax. */
  readonly isHex: boolean;
  /** Number of hexadecimal digits in the source token, excluding whitespace. */
  readonly hexDigitCount: number;
  constructor(bytes: Uint8Array, isHex?: boolean, hexDigitCount?: number);
}
```

### PdfRef

```text
// Indirect reference (N G R)
class PdfRef {
  readonly num: number;
  readonly gen: number;
  constructor(num: number, gen: number);
}
```

### PdfStream

```text
// PDF stream object (raw is the on-file byte sequence before filters are applied)
class PdfStream {
  readonly dict: PdfDict;
  readonly raw: Uint8Array;
  readonly objNum: number;
  readonly genNum: number;
  constructor(dict: PdfDict, raw: Uint8Array, objNum?: number, genNum?: number);
}
```

### mergePdfFiles

```text
function mergePdfFiles(pdfs: Uint8Array[], options?: PdfMergeOptions): Uint8Array;
```

### collectPdfPages

```text
// Walk the Pages tree and collect all pages in document order. Inheritable attributes (§7.7.3.4) are resolved from ancestor nodes onto each page.
function collectPdfPages(doc: PdfDocument): CollectedPage[];
```

### decodePdfTextStringBytes

```text
// Decode an ISO 32000 text string from UTF-16BE, PDF 2.0 UTF-8, or PDFDocEncoding.
function decodePdfTextStringBytes(bytes: Uint8Array): string;
```

### encodePdfTextStringBytes

```text
// Encode a text string as UTF-16BE with BOM, valid in PDF 1.2 and later.
function encodePdfTextStringBytes(text: string): Uint8Array;
```

## Type-only exports

### PdfDict

```text
// PDF dictionary (keys are names without the leading /)
type PdfDict = Map<string, PdfValue>;
```

### PdfValue

```text
type PdfValue = null | boolean | number | PdfName | PdfString | PdfRef | PdfValue[] | PdfDict | PdfStream;
```

### CollectedPage

```text
// Info for one page collected from the Pages tree
interface CollectedPage {
  /** Indirect reference to the Page object */
  ref: PdfRef;
  /** Page dictionary */
  dict: PdfDict;
  /** Inheritance-resolved /Resources (the page's own or an ancestor's) */
  resources: PdfValue;
  /** Inheritance-resolved /MediaBox */
  mediaBox: PdfValue;
  /** Inheritance-resolved /CropBox */
  cropBox: PdfValue;
  /** Inheritance-resolved /Rotate */
  rotate: PdfValue;
}
```

## Referenced definitions (no direct import)

### PdfParseOptions

```text
interface PdfParseOptions {
  password?: string;
  recipient?: PubSecCredential;
  /** Resolves a file specification used by an external-file stream dictionary. */
  externalFileResolver?: (fileSpecification: PdfValue) => Uint8Array;
}
```

### PdfMergeOptions

```text
interface PdfMergeOptions {
  password?: string;
  passwords?: string[];
}
```

## Referenced contracts

* [PubSecCredential](../signatures/encryption.md)
