---
type: reference
title: "Rewrite, append revisions, linearize and redact"
description: "appendIncrementalUpdate, rewritePdfToTraditional, linearizePdf and applyPdfRedactions."
package_version: "1.1.0"
---

# Rewrite, append revisions, linearize and redact

Incremental updates retain prior bytes. Use applyPdfRedactions to apply Redact annotations and rebuild a file. Reopen and verify content after a rewrite.

[`tsreport-core`](../lookup.md) · [Inspect and rewrite existing PDF files](../../advanced/objects.md)

## Runtime exports

### applyPdfRedactions

```text
// Applies Redact annotations and returns a newly reconstructed PDF. The original content streams and object graph are never copied into the result.
function applyPdfRedactions(bytes: Uint8Array, options?: PdfRedactionApplyOptions): Uint8Array;
```

### appendIncrementalUpdate

```text
function appendIncrementalUpdate(original: Uint8Array, objects: IncrementalObject[], trailerExtra?: Record<string, string>, options?: IncrementalUpdateOptions): Uint8Array;
```

### rewritePdfToTraditional

```text
function rewritePdfToTraditional(bytes: Uint8Array, password?: string): Uint8Array;
```

### linearizePdf

```text
function linearizePdf(bytes: Uint8Array, password?: string): Uint8Array;
```

## Type-only exports

### PdfRedactionApplyOptions

```text
interface PdfRedactionApplyOptions extends PdfImportOptions {
  annotationNames?: string[]; // Apply only Redact annotations whose /NM value occurs in this list. Omit to apply every Redact annotation.
  fonts?: Record<string, Font>; // Fonts used when an input font is not embedded. Keys are font family names or /DA resource names without '/'.
  output?: Omit<PdfBackendOptions, 'annotations' | 'images' | 'fonts'>; // Additional PDF output settings. Annotation, image, and font resources are owned by the redaction operation.
}
```

### IncrementalObject

```text
interface IncrementalObject {
  num: number; // Object number (reuse an existing number to replace that object).
  gen?: number; // Generation number (default 0).
  body: string | Uint8Array; // Object body between "obj" and "endobj": a dictionary/value or stream bytes.
}
```

### IncrementalUpdateOptions

```text
interface IncrementalUpdateOptions {
  xrefFormat?: 'table' | 'stream'; // Cross-reference representation for the new revision. Defaults to a classic table.
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [PdfImportOptions](import.md)
* [PdfBackendOptions](../render/pdf.md)
