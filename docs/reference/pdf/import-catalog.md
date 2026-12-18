---
type: reference
title: "Imported catalog and document metadata"
description: "Read catalog entries with PdfImporter."
package_version: "1.0.1"
---

# Imported catalog and document metadata

Read catalog entries with PdfImporter. Preserve the relationships between attachments, destinations and page indices when combining documents. Treat imported scripts as inert data.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### ImportedOutlineNode

```text
// One imported outline (bookmark) node.
interface ImportedOutlineNode {
  title: string;
  /** 0-based destination page (absent when the destination has no page) */
  pageIndex?: number;
  /** Destination y from the page top (pt), when the destination carries one */
  y?: number;
  /** URI action target (mutually exclusive with pageIndex) */
  uri?: string;
  /** Complete outline action dictionary, retained but never executed. */
  actionModel?: PdfActionDef;
  /** Complete outline destination with a semantic page reference. */
  destination?: PdfDestinationDef;
  children: ImportedOutlineNode[];
}
```

### ImportedEmbeddedFile

```text
interface ImportedEmbeddedFile {
  /** File specification name (/UF preferred, else /F). */
  name: string;
  /** Decoded embedded file bytes. */
  data: Uint8Array;
  /** File description (/Desc), when present. */
  description?: string;
  /** Embedded file stream /Subtype MIME type, when present. */
  mimeType?: string;
  /** Embedded file /Params /CreationDate, when present. */
  creationDate?: Date;
  /** Embedded file /Params /ModDate, when present. */
  modificationDate?: Date;
  /** Embedded file /Params /CheckSum. */
  checksum?: Uint8Array;
  /** Embedded file /Params /Mac. */
  mac?: PdfEmbeddedFileMacParameters;
  /** Associated-file relationship (/AFRelationship), when present. */
  relationship?: PdfAFRelationship;
  /** Portfolio collection values from the file specification /CI dictionary. */
  collectionItem?: Record<string, string | number | Date | {
      value: string | number | Date;
      prefix?: string;
  }>;
  /** PDF 2.0 collection folder ID encoded in the EmbeddedFiles name-tree key. */
  folderId?: number;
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
  /** Zero-based page index where this label range starts. */
  pageIndex: number;
  /** Label style: 'D' decimal, 'R'/'r' Roman, 'A'/'a' letters. */
  style?: string;
  /** Prefix prepended to the generated number. */
  prefix?: string;
  /** First number in the range (/St). */
  start?: number;
}
```

### ImportedJavaScript

```text
interface ImportedJavaScript {
  /** Name-tree key. */
  name: string;
  /** /JS document-level JavaScript source. */
  script: string;
}
```

### ImportedCollection

```text
interface ImportedCollection extends PdfCollection {
  /** Schema fields, in schema iteration order. */
  schema: ImportedCollectionField[];
  /** /D initial document name. */
  initialDocument?: string;
  /** /View mode (D/T/H/C). */
  view?: PdfCollection['view'];
  /** Collection sort keys and ascending order. */
  sort?: {
      keys: string[];
      ascending?: boolean | boolean[];
  };
  /** Decoded folder thumbnail resources keyed by PdfCollectionFolder.thumbnailImageId. */
  images: Record<string, Uint8Array>;
}
```

### ImportedCollectionField

```text
interface ImportedCollectionField {
  /** Schema key (name-tree key of the field in /Schema). */
  key: string;
  /** /N human-readable field name. */
  name: string;
  /** /Subtype field type (S/D/N/F/Desc). */
  subtype: PdfCollectionFieldSubtype;
  /** /O display order. */
  order?: number;
  /** /V visible flag. */
  visible?: boolean;
  /** /E editable flag. */
  editable?: boolean;
}
```

### ImportedDocumentPart

```text
// One document part from the catalog /DPartRoot hierarchy (ISO 32000-2 14.12).
interface ImportedDocumentPart {
  /** First page index (0-based, inclusive), present on leaf nodes. */
  startPage?: number;
  /** Last page index (0-based, inclusive), present on leaf nodes. */
  endPage?: number;
  /** /DPM document-part metadata values, when present. */
  metadata?: Record<string, PdfDocumentPartMetadataValue>;
  /** Immediate descendants, preserving the /DParts array-of-arrays grouping. */
  children?: ImportedDocumentPart[][];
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
  /** /I thread information entries, when present. */
  info?: PdfArticleInfo;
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

### ImportedMetadata

```text
// Trailer /Info dictionary entries (round-trips PdfBackend metadata).
interface ImportedMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  /** /CreationDate as the raw PDF date string (D:YYYYMMDD...). */
  creationDate?: string;
  /** /ModDate as the raw PDF date string. */
  modDate?: string;
  /** /Trapped: 'True' | 'False' | 'Unknown'. */
  trapped?: string;
  /** Any further Info entries (custom keys) as text/number/boolean values. */
  custom?: Record<string, string | number | boolean>;
  /** Parsed and byte-exact document-level XMP packet. */
  xmp?: ParsedPdfXmpMetadata;
}
```

### ImportedViewerPreferences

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
