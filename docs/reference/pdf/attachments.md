---
type: reference
title: "Files, portfolios and web capture"
description: "PdfEmbeddedFile, PdfCollection, folder hierarchy and Web Capture."
package_version: "1.0.4"
---

# Files, portfolios and web capture

Supply embeddedFiles before referencing names in a collection. Match schema keys to sort keys. Preserve folder membership and Web Capture page and image references.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

## Type-only exports

### PdfEmbeddedFile

```text
interface PdfEmbeddedFile {
  name: string; // Name used in the EmbeddedFiles name tree and as the file specification.
  data: Uint8Array; // Embedded file bytes.
  description?: string; // Optional file description shown by PDF viewers.
  mimeType?: string; // MIME type written as the EmbeddedFile stream /Subtype.
  creationDate?: Date; // Creation timestamp written to the EmbeddedFile /Params dictionary.
  modificationDate?: Date; // Modification timestamp written to the EmbeddedFile /Params dictionary.
  checksum?: Uint8Array; // 16-byte MD5 digest written to EmbeddedFile /Params /CheckSum.
  mac?: PdfEmbeddedFileMacParameters; // Classic Mac file information written to EmbeddedFile /Params /Mac.
  collectionItem?: Record<string, PdfCollectionItemValue>; // Per-file collection item values keyed by PdfCollectionField.key.
  folderId?: number; // PDF 2.0 collection folder ID. The name-tree key is encoded as <ID>name.
  relationship?: PdfAFRelationship; // Associated-file relationship (PDF/A-3 and PDF 2.0 /AFRelationship). When set, the file is also referenced from the document catalog /AF array.
}
```

### PdfEmbeddedFileMacParameters

```text
interface PdfEmbeddedFileMacParameters {
  subtype?: string; // Mac file type byte string.
  creator?: string; // Mac creator signature byte string.
  resourceFork?: Uint8Array; // Resource-fork bytes embedded as the /ResFork stream.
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
  schema?: PdfCollectionField[]; // Collection schema fields.
  initialDocument?: string; // Initial embedded file name.
  view?: PdfCollectionView; // Collection view mode. C requires a navigator.
  navigator?: PdfCollectionNavigator; // PDF 2.0 navigator. Required when view is C.
  colors?: PdfCollectionColors;
  sort?: PdfCollectionSort; // Collection sort dictionary.
  folders?: PdfCollectionFolder; // Root of the PDF 2.0 folder hierarchy.
  split?: PdfCollectionSplit;
}
```

### PdfCollectionField

```text
interface PdfCollectionField {
  key: string; // Collection schema key used in /Schema and file /CI dictionaries.
  name: string; // Human-readable field name stored in /N.
  subtype: PdfCollectionFieldSubtype; // PDF collection field subtype.
  order?: number; // Field order in the collection UI.
  visible?: boolean; // Whether the field is visible.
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
  value: string | number | Date; // Actual collection value stored in /D.
  prefix?: string; // Optional prefix stored in /P.
}
```

### PdfCollectionSort

```text
interface PdfCollectionSort {
  keys: string[]; // Schema keys used as the sort keys.
  ascending?: boolean | boolean[]; // Sort direction: single boolean for all keys or one boolean per key.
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
  layouts: string[]; // Named layouts in preference order; the final entry must be D, T, or H.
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
  freeIdRanges?: Array<[number, number]>; // Inclusive free-ID ranges. Valid only on the root folder.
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
  commandIndex?: number; // Zero-based index in PdfWebCapture.commands. Valid only for page sets.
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

### PdfWebCaptureContentSetBase (local to PdfWebCapturePageSet)

```text
interface PdfWebCaptureContentSetBase {
  identifier: Uint8Array;
  objects: PdfWebCaptureContentObject[];
  sources: PdfWebCaptureSource | PdfWebCaptureSource[];
  urls: string[]; // URL name-tree keys that resolve to this content set.
  contentType?: string;
  createdAt?: Date;
}
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
