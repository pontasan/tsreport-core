---
type: reference
title: "Files, portfolios and web capture"
description: "Supply embedded files before referencing them in a collection."
package_version: "1.0.1"
---

# Files, portfolios and web capture

Supply embedded files before referencing them in a collection. Keep IDs, file names, sort keys and folder membership consistent. Web capture objects retain their own page and image references.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### PdfEmbeddedFile

```text
interface PdfEmbeddedFile {
  /** Name used in the EmbeddedFiles name tree and as the file specification. */
  name: string;
  /** Embedded file bytes. */
  data: Uint8Array;
  /** Optional file description shown by PDF viewers. */
  description?: string;
  /** MIME type written as the EmbeddedFile stream /Subtype. */
  mimeType?: string;
  /** Creation timestamp written to the EmbeddedFile /Params dictionary. */
  creationDate?: Date;
  /** Modification timestamp written to the EmbeddedFile /Params dictionary. */
  modificationDate?: Date;
  /** 16-byte MD5 digest written to EmbeddedFile /Params /CheckSum. */
  checksum?: Uint8Array;
  /** Classic Mac file information written to EmbeddedFile /Params /Mac. */
  mac?: PdfEmbeddedFileMacParameters;
  /** Per-file collection item values keyed by PdfCollectionField.key. */
  collectionItem?: Record<string, PdfCollectionItemValue>;
  /** PDF 2.0 collection folder ID. The name-tree key is encoded as <ID>name. */
  folderId?: number;
  /** Associated-file relationship (PDF/A-3 and PDF 2.0 /AFRelationship). When set, the file is also referenced from the document catalog /AF array. */
  relationship?: PdfAFRelationship;
}
```

### PdfEmbeddedFileMacParameters

```text
interface PdfEmbeddedFileMacParameters {
  /** Mac file type byte string. */
  subtype?: string;
  /** Mac creator signature byte string. */
  creator?: string;
  /** Resource-fork bytes embedded as the /ResFork stream. */
  resourceFork?: Uint8Array;
}
```

### PdfAFRelationship

```text
// PDF 2.0 associated-file relationship (ISO 32000-2 §7.11.4.2).
type PdfAFRelationship = 'Source' | 'Data' | 'Alternative' | 'Supplement' | 'EncryptedPayload' | 'FormData' | 'Schema' | 'Unspecified';
```

### PdfCollection

```text
interface PdfCollection {
  /** Collection schema fields. */
  schema?: PdfCollectionField[];
  /** Initial embedded file name. */
  initialDocument?: string;
  /** Collection view mode: details, tile, or hidden. */
  view?: PdfCollectionView;
  /** PDF 2.0 navigator. Required when view is C. */
  navigator?: PdfCollectionNavigator;
  colors?: PdfCollectionColors;
  /** Collection sort dictionary. */
  sort?: PdfCollectionSort;
  /** Root of the PDF 2.0 folder hierarchy. */
  folders?: PdfCollectionFolder;
  split?: PdfCollectionSplit;
}
```

### PdfCollectionField

```text
interface PdfCollectionField {
  /** Collection schema key used in /Schema and file /CI dictionaries. */
  key: string;
  /** Human-readable field name stored in /N. */
  name: string;
  /** PDF collection field subtype. */
  subtype: PdfCollectionFieldSubtype;
  /** Field order in the collection UI. */
  order?: number;
  /** Whether the field is visible. */
  visible?: boolean;
  /** Whether the field is editable. */
  editable?: boolean;
}
```

### PdfCollectionFieldSubtype

```text
type PdfCollectionFieldSubtype = 'S' | 'D' | 'N' | 'F' | 'Desc' | 'ModDate' | 'CreationDate' | 'Size' | 'CompressedSize';
```

### PdfCollectionItemValue

```text
type PdfCollectionItemValue = string | number | Date | PdfCollectionSubitem;
```

### PdfCollectionSubitem

```text
interface PdfCollectionSubitem {
  /** Actual collection value stored in /D. */
  value: string | number | Date;
  /** Optional prefix stored in /P. */
  prefix?: string;
}
```

### PdfCollectionSort

```text
interface PdfCollectionSort {
  /** Schema keys used as the sort keys. */
  keys: string[];
  /** Sort direction: single boolean for all keys or one boolean per key. */
  ascending?: boolean | boolean[];
}
```

### PdfCollectionView

```text
type PdfCollectionView = 'D' | 'T' | 'H' | 'C';
```

### PdfCollectionRgb

```text
type PdfCollectionRgb = [number, number, number];
```

### PdfCollectionColors

```text
interface PdfCollectionColors {
  background?: PdfCollectionRgb;
  cardBackground?: PdfCollectionRgb;
  cardBorder?: PdfCollectionRgb;
  primaryText?: PdfCollectionRgb;
  secondaryText?: PdfCollectionRgb;
}
```

### PdfCollectionSplit

```text
interface PdfCollectionSplit {
  direction?: 'H' | 'V' | 'N';
  position?: number;
}
```

### PdfCollectionNavigator

```text
interface PdfCollectionNavigator {
  /** Named layouts in preference order; the final entry must be D, T, or H. */
  layouts: string[];
}
```

### PdfCollectionFolder

```text
interface PdfCollectionFolder {
  id: number;
  name: string;
  collectionItem?: Record<string, PdfCollectionItemValue>;
  description?: string;
  creationDate?: Date;
  modificationDate?: Date;
  thumbnailImageId?: string;
  /** Inclusive free-ID ranges. Valid only on the root folder. */
  freeIdRanges?: Array<[number, number]>;
  children?: PdfCollectionFolder[];
}
```

### PdfWebCaptureUrlAlias

```text
interface PdfWebCaptureUrlAlias {
  destinationUrl: string;
  chains?: string[][];
}
```

### PdfWebCaptureSource

```text
interface PdfWebCaptureSource {
  urls: string | PdfWebCaptureUrlAlias;
  timestamp?: Date;
  expiresAt?: Date;
  submission?: 0 | 1 | 2;
  /** Zero-based index in PdfWebCapture.commands. Valid only for page sets. */
  commandIndex?: number;
}
```

### PdfWebCaptureCommandSettings

```text
interface PdfWebCaptureCommandSettings {
  global?: Record<string, PdfRawValueDef>;
  converters?: Record<string, Record<string, PdfRawValueDef>>;
}
```

### PdfWebCapturePostedData

```text
type PdfWebCapturePostedData = {
  kind: 'string';
  bytes: Uint8Array;
} | {
  kind: 'stream';
  data: Uint8Array;
  entries?: Record<string, PdfRawValueDef>;
};
```

### PdfWebCaptureCommand

```text
interface PdfWebCaptureCommand {
  url: string;
  levels?: number;
  flags?: number;
  postedData?: PdfWebCapturePostedData;
  contentType?: string;
  headers?: Uint8Array;
  settings?: PdfWebCaptureCommandSettings;
}
```

### PdfWebCaptureContentObject

```text
type PdfWebCaptureContentObject = {
  kind: 'page';
  pageIndex: number;
  preferredZoom?: number;
} | {
  kind: 'image';
  imageId: string;
};
```

### PdfWebCapturePageSet

```text
interface PdfWebCapturePageSet extends PdfWebCaptureContentSetBase {
  kind: 'page';
  title?: string;
  textIdentifier?: Uint8Array;
}
```

### PdfWebCaptureImageSet

```text
interface PdfWebCaptureImageSet extends PdfWebCaptureContentSetBase {
  kind: 'image';
  referenceCounts: number | number[];
}
```

### PdfWebCaptureContentSet

```text
type PdfWebCaptureContentSet = PdfWebCapturePageSet | PdfWebCaptureImageSet;
```

### PdfWebCapture

```text
// Web Capture content database and the commands that produced it.
interface PdfWebCapture {
  version: 1;
  commands?: PdfWebCaptureCommand[];
  contentSets: PdfWebCaptureContentSet[];
}
```

## Referenced definitions (no direct import)

### PdfWebCaptureContentSetBase

```text
interface PdfWebCaptureContentSetBase {
  identifier: Uint8Array;
  objects: PdfWebCaptureContentObject[];
  sources: PdfWebCaptureSource | PdfWebCaptureSource[];
  /** URL name-tree keys that resolve to this content set. */
  urls: string[];
  contentType?: string;
  createdAt?: Date;
}
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
