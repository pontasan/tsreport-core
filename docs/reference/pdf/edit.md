---
type: reference
title: "Rewrite, append revisions, linearize and redact"
description: "Use an incremental update to preserve the original byte prefix."
package_version: "1.0.1"
---

# Rewrite, append revisions, linearize and redact

Use an incremental update to preserve the original byte prefix. Redaction rebuilds a new file. Reopen the output and verify the intended content and retained features.

[Usage guide](../../advanced/objects.md) · [Import rules](../lookup.md)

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
  /** Apply only Redact annotations whose /NM value occurs in this list. Omit to apply every Redact annotation. */
  annotationNames?: string[];
  /** Fonts used when an input font is not embedded. Keys are font family names or /DA resource names without '/'. */
  fonts?: Record<string, Font>;
  /** Additional PDF output settings. Annotation, image, and font resources are owned by the redaction operation. */
  output?: Omit<PdfBackendOptions, 'annotations' | 'images' | 'fonts'>;
}
```

### IncrementalObject

```text
interface IncrementalObject {
  /** Object number (reuse an existing number to replace that object). */
  num: number;
  /** Generation number (default 0). */
  gen?: number;
  /** Object body between "obj" and "endobj": a dictionary/value or stream bytes. */
  body: string | Uint8Array;
}
```

### IncrementalUpdateOptions

```text
interface IncrementalUpdateOptions {
  /** Cross-reference representation for the new revision. Defaults to a classic table. */
  xrefFormat?: 'table' | 'stream';
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [PdfImportOptions](import.md)
* [PdfBackendOptions](../render/pdf.md)
