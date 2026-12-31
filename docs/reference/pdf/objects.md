---
type: reference
title: "Parse objects, resolve page trees and merge files"
description: "parsePdf, parsePdfObject, PdfDocument, page trees and mergePdfFiles."
package_version: "1.4.0"
---

# Parse objects, resolve page trees and merge files

Use parsePdf for file bytes and parsePdfObject for one direct value. Resolve references and decode streams through the owning PdfDocument. PdfName and PdfString encode different PDF objects.

[`tsreport-core`](../lookup.md) · [Inspect and rewrite existing PDF files](../../advanced/objects.md)

## Runtime exports

### parsePdf

`validationMode: 'structural'` retains the generation of free object zero. During image import only, it permits an incomplete Adler-32 prefix after a complete unpredicted Flate payload or a short final PNG predictor row with a complete checksum. Both require an exact image byte count. Every available checksum byte must match. Embedded font import accepts only complete repetitions of the final left side bearing after all declared metrics. See [page import](../../output/import.md) for the conditions. Generic `decodeStream` stays strict. Simple font codes are one byte in both modes.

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
  readonly headerVersion: string; // Version declared by the file header before any catalog /Version override.
  readonly trailer: PdfDict; // Trailer dictionary of the newest (first) xref section
  static parse(bytes: Uint8Array, options?: PdfParseOptions): PdfDocument; // Parse a PDF binary
  resolve(value: PdfValue): PdfValue; // Resolve an indirect reference (any other value is returned as-is)
  getObject(num: number, generation?: number): PdfValue; // Get an object by object number (free/undefined yields null)
  getObjectGeneration(num: number): number | null; // Return the active cross-reference generation, including a free entry's next generation.
  getObjectReferences(): PdfRef[]; // Return every active in-use indirect object reference in object-number order.
  getPdfALexicalViolations(): readonly string[]; // Return physical-file lexical deviations that PDF/A makes non-conforming.
  getPdfA1LexicalViolations(): readonly string[]; // Return physical-file lexical deviations specific to ISO 19005-1.
  /** Return the parsed xref-section trailers in newest-to-oldest chain order. */
  getXrefSections(): ReadonlyArray<{
    offset: number;
    trailer: PdfDict;
  }>;
  hasXrefStreams(): boolean; // Whether any primary or hybrid cross-reference section is a stream.
  hasObjectStreams(): boolean; // Whether the active cross-reference map addresses any compressed object.
  isObjectFree(num: number): boolean; // Whether the active cross-reference entry marks this object number free.
  getFreeObjectNext(num: number): number | null; // Return the next object number stored in a free cross-reference entry.
  getCatalog(): PdfDict; // Get the catalog (Document Catalog)
  readonly structural: boolean; // True for structural cross-reference validation and import-specific resource handling.
  decodeStream(stream: PdfStream): Uint8Array; // Apply the stream's filters and return the decoded data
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
  readonly isHex: boolean; // Whether the source token used hexadecimal-string syntax.
  readonly hexDigitCount: number; // Number of hexadecimal digits in the source token, excluding whitespace.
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
function collectPdfPages(doc: PdfDocument, indexed?: boolean): CollectedPage[];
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
  ref: PdfRef; // Indirect reference to the Page object
  dict: PdfDict; // Page dictionary
  resources: PdfValue; // Inheritance-resolved /Resources (the page's own or an ancestor's)
  mediaBox: PdfValue; // Inheritance-resolved /MediaBox
  cropBox: PdfValue; // Inheritance-resolved /CropBox
  rotate: PdfValue; // Inheritance-resolved /Rotate
}
```

### PdfParseOptions

```text
interface PdfParseOptions {
  validationMode?: 'strict' | 'structural'; // Strict by default. Structural import rules are described below.
  password?: string;
  recipient?: PubSecCredential;
  externalFileResolver?: (fileSpecification: PdfValue) => Uint8Array; // Resolves a file specification used by an external-file stream dictionary.
}
```

## Referenced definitions (no direct import)

### PdfMergeOptions (local to mergePdfFiles)

```text
interface PdfMergeOptions {
  password?: string;
  passwords?: string[];
}
```

## Referenced contracts

* [PubSecCredential](../signatures/encryption.md)
