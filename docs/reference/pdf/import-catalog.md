---
type: reference
title: "Imported catalog and document metadata"
description: "PdfImporter results for outlines, metadata, collections, names and actions."
package_version: "1.1.0"
---

# Imported catalog and document metadata

Use PdfImporter methods on an opened document. Remap destinations after changing page order. Treat imported scripts as data.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

## Type-only exports

### ImportedOutlineNode

```text
// One imported outline (bookmark) node.
interface ImportedOutlineNode {
  title: string;
  pageIndex?: number; // 0-based destination page (absent when the destination has no page)
  y?: number; // Destination y from the page top (pt), when the destination carries one
  uri?: string; // URI action target (mutually exclusive with pageIndex)
  actionModel?: PdfActionDef; // Complete outline action dictionary, retained but never executed.
  destination?: PdfDestinationDef; // Complete outline destination with a semantic page reference.
  children: ImportedOutlineNode[];
}
```

### ImportedEmbeddedFile

```text
interface ImportedEmbeddedFile {
  name: string; // File specification name (/UF preferred, else /F).
  data: Uint8Array; // Decoded embedded file bytes.
  description?: string; // File description (/Desc), when present.
  mimeType?: string; // Embedded file stream /Subtype MIME type, when present.
  creationDate?: Date; // Embedded file /Params /CreationDate, when present.
  modificationDate?: Date; // Embedded file /Params /ModDate, when present.
  checksum?: Uint8Array; // Embedded file /Params /CheckSum.
  mac?: PdfEmbeddedFileMacParameters; // Embedded file /Params /Mac.
  relationship?: PdfAFRelationship; // Associated-file relationship (/AFRelationship), when present.
  /** Portfolio collection values from the file specification /CI dictionary. */
  collectionItem?: Record<string, string | number | Date | {
    value: string | number | Date;
    prefix?: string;
  }>;
  folderId?: number; // PDF 2.0 collection folder ID encoded in the EmbeddedFiles name-tree key.
}
```

### ImportedLinkAction

```text
type ImportedLinkAction = {
  type: 'launch';
  file: string;
  newWindow?: boolean;
} | {
  type: 'hide';
  targets: string[];
  hide: boolean;
} | {
  type: 'submitForm';
  url: string;
  fields?: string[];
  flags?: number;
} | {
  type: 'resetForm';
  fields?: string[];
  flags?: number;
};
```

### ImportedNamedDestination

```text
interface ImportedNamedDestination {
  name: string;
  destination: PdfDestinationDef;
}
```

### ImportedNameTreeEntry

```text
interface ImportedNameTreeEntry {
  name: string;
  value: PdfRawValueDef;
}
```

### ImportedNumberTreeEntry

```text
interface ImportedNumberTreeEntry {
  key: number;
  value: PdfRawValueDef;
}
```

### ImportedPageLabel

```text
interface ImportedPageLabel {
  pageIndex: number; // Zero-based page index where this label range starts.
  style?: string; // Label style: 'D' decimal, 'R'/'r' Roman, 'A'/'a' letters.
  prefix?: string; // Prefix prepended to the generated number.
  start?: number; // First number in the range (/St).
}
```

### ImportedJavaScript

```text
interface ImportedJavaScript {
  name: string; // Name-tree key.
  script: string; // /JS document-level JavaScript source.
}
```

### ImportedCollection

Inherits `initialDocument`, `view` and `sort` from [PdfCollection](attachments.md). Omit `view` when unspecified. [Version scope](../../development/api.md).

```text
interface ImportedCollection extends PdfCollection {
  schema: ImportedCollectionField[]; // Schema fields, in schema iteration order.
  images: Record<string, Uint8Array>; // Decoded folder thumbnail resources keyed by PdfCollectionFolder.thumbnailImageId.
}
```

### ImportedCollectionField

```text
interface ImportedCollectionField {
  key: string; // Schema key (name-tree key of the field in /Schema).
  name: string; // /N human-readable field name.
  subtype: PdfCollectionFieldSubtype; // /Subtype field type (S/D/N/F/Desc).
  order?: number; // /O display order.
  visible?: boolean; // /V visible flag.
  editable?: boolean; // /E editable flag.
}
```

### ImportedDocumentPart

```text
// One document part from the catalog /DPartRoot hierarchy (ISO 32000-2 14.12).
interface ImportedDocumentPart {
  startPage?: number; // First page index (0-based, inclusive), present on leaf nodes.
  endPage?: number; // Last page index (0-based, inclusive), present on leaf nodes.
  metadata?: Record<string, PdfDocumentPartMetadataValue>; // /DPM document-part metadata values, when present.
  children?: ImportedDocumentPart[][]; // Immediate descendants, preserving the /DParts array-of-arrays grouping.
}
```

### ImportedDocumentPartHierarchy

```text
interface ImportedDocumentPartHierarchy {
  root: ImportedDocumentPart;
  nodeNameList?: string[];
  recordLevel?: number;
}
```

### ImportedArticleThread

```text
// One article thread from the catalog /Threads array (round-trips PdfBackend articleThreads).
interface ImportedArticleThread {
  info?: PdfArticleInfo; // /I thread information entries, when present.
  /** Ordered beads following the /N chain from /F. */
  beads: {
    pageIndex: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
  /** PDF 2.0 thread metadata stream. */
  metadata?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
}
```

### ImportedCatalogModel

```text
// Catalog dictionaries that are independent of page display and name trees.
interface ImportedCatalogModel {
  uri?: {
    base?: Uint8Array;
    entries: Record<string, PdfRawValueDef>;
  };
  language?: string;
  spiderInfo?: ImportedWebCapture;
  extensions?: PdfDeveloperExtensions;
  markInfo?: Record<string, PdfRawValueDef>;
  legal?: Record<string, PdfRawValueDef>;
  requirements?: PdfDocumentRequirement[];
  permissions?: Record<string, PdfRawValueDef>;
  additionalActions?: Record<string, PdfActionDef>;
  outputIntents?: PdfOutputIntent[];
}
```

### ImportedWebCapture

```text
// Typed Web Capture database plus image resources needed to re-emit image sets.
interface ImportedWebCapture extends PdfWebCapture {
  images: Record<string, Uint8Array>;
}
```

## Referenced definitions (no direct import)

### ImportedMetadata (local to PdfImporter)

```text
// Trailer /Info dictionary entries (round-trips PdfBackend metadata).
interface ImportedMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: string; // /CreationDate as the raw PDF date string (D:YYYYMMDD...).
  modDate?: string; // /ModDate as the raw PDF date string.
  trapped?: string; // /Trapped: 'True' | 'False' | 'Unknown'.
  custom?: Record<string, string | number | boolean>; // Any further Info entries (custom keys) as text/number/boolean values.
  xmp?: ParsedPdfXmpMetadata; // Parsed and byte-exact document-level XMP packet.
}
```

### ImportedViewerPreferences (local to PdfImporter)

```text
// Catalog /ViewerPreferences entries (round-trips PdfBackend viewerPreferences).
interface ImportedViewerPreferences {
  hideToolbar?: boolean;
  hideMenubar?: boolean;
  hideWindowUI?: boolean;
  fitWindow?: boolean;
  centerWindow?: boolean;
  displayDocTitle?: boolean;
  nonFullScreenPageMode?: string;
  direction?: string;
  viewArea?: string;
  viewClip?: string;
  printArea?: string;
  printClip?: string;
  printScaling?: string;
  duplex?: string;
  pickTrayByPDFSize?: boolean;
  printPageRange?: number[];
  numCopies?: number;
}
```

## Referenced contracts

* [PdfAFRelationship, PdfCollection, PdfCollectionFieldSubtype, PdfEmbeddedFileMacParameters, PdfWebCapture](attachments.md)
* [PdfArticleInfo, PdfDocumentPartMetadataValue, PdfDocumentRequirement](catalog.md)
* [ParsedPdfXmpMetadata, PdfDeveloperExtensions](metadata.md)
* [PdfOutputIntent](pages.md)
* [PdfActionDef, PdfDestinationDef, PdfRawValueDef](../template/actions.md)
