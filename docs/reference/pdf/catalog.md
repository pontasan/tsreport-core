---
type: reference
title: "Catalog, navigation, pages and output profiles"
description: "Set document-wide preferences on PdfBackendOptions."
package_version: "1.0.1"
---

# Catalog, navigation, pages and output profiles

Set document-wide preferences on PdfBackendOptions. Key pageOptions by final page index. Select compatible boxes, output intents and metadata before rendering.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### PdfInfoCustomValue

```text
type PdfInfoCustomValue = string | number | boolean | Date | {
  type: 'name';
  value: string;
};
```

### PdfPageMode

```text
type PdfPageMode = 'UseNone' | 'UseOutlines' | 'UseThumbs' | 'FullScreen' | 'UseOC' | 'UseAttachments';
```

### PdfPageLayout

```text
type PdfPageLayout = 'SinglePage' | 'OneColumn' | 'TwoColumnLeft' | 'TwoColumnRight' | 'TwoPageLeft' | 'TwoPageRight';
```

### PdfDocumentPartMetadataValue

```text
type PdfDocumentPartMetadataValue = string | number | boolean | Date | {
  type: 'name';
  value: string;
} | PdfDocumentPartMetadataValue[] | {
  [key: string]: PdfDocumentPartMetadataValue;
};
```

### PdfDocumentPart

```text
interface PdfDocumentPart {
  /** First page index (0-based, inclusive). Required on a leaf node. */
  startPage?: number;
  /** Last page index (0-based, inclusive). Omitted when equal to startPage. */
  endPage?: number;
  /** Document-part metadata written as the /DPart /DPM dictionary. */
  metadata?: Record<string, PdfDocumentPartMetadataValue>;
  /** Immediate descendants, grouped exactly as the PDF /DParts array of arrays. */
  children?: PdfDocumentPart[][];
}
```

### PdfDocumentPartHierarchy

```text
// Complete PDF 2.0 document-part hierarchy rooted at DPartRootNode.
interface PdfDocumentPartHierarchy {
  root: PdfDocumentPart;
  /** DPM key names that identify nodes at successive hierarchy levels. */
  nodeNameList?: string[];
  /** Zero-based hierarchy level whose DPM is a document record. */
  recordLevel?: number;
}
```

### PdfDestinationFit

```text
type PdfDestinationFit = 'XYZ' | 'Fit' | 'FitH' | 'FitV' | 'FitR' | 'FitB' | 'FitBH' | 'FitBV';
```

### PdfOpenAction

```text
interface PdfOpenAction {
  /** Zero-based page index. */
  pageIndex: number;
  /** PDF destination fit mode. Coordinates use report top-left user space. */
  fit: PdfDestinationFit;
  x?: number;
  y?: number;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  zoom?: number | null;
}
```

### PdfNamedDestination

```text
interface PdfNamedDestination {
  name: string;
  destination: PdfDestinationDef;
}
```

### PdfNameTreeEntry

```text
interface PdfNameTreeEntry {
  name: string;
  value: PdfRawValueDef;
}
```

### PdfNumberTreeEntry

```text
interface PdfNumberTreeEntry {
  key: number;
  value: PdfRawValueDef;
}
```

### PdfJavaScriptAction

```text
interface PdfJavaScriptAction {
  /** Name used in the JavaScript name tree. */
  name: string;
  /** JavaScript source stored in the action dictionary /JS entry. */
  script: string;
}
```

### PdfArticleInfo

```text
interface PdfArticleInfo extends PdfMetadata {
  /** Article title stored in the thread information dictionary. */
  title?: string;
  /** Article author stored in the thread information dictionary. */
  author?: string;
  /** Article subject stored in the thread information dictionary. */
  subject?: string;
  /** Article keywords stored in the thread information dictionary. */
  keywords?: string;
}
```

### PdfArticleBead

```text
interface PdfArticleBead {
  /** Zero-based page index containing this bead rectangle. */
  pageIndex: number;
  /** Bead rectangle in report top-left user coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### PdfArticleThread

```text
interface PdfArticleThread {
  /** Optional PDF thread information dictionary. */
  info?: PdfArticleInfo;
  /** Ordered article beads. The generated /N and /V links form a closed chain. */
  beads: PdfArticleBead[];
  /** PDF 2.0 thread metadata stream. */
  metadata?: Extract<PdfRawValueDef, {
      kind: 'stream';
  }>;
}
```

### PdfDocumentRequirementType

```text
type PdfDocumentRequirementType = 'OCInteract' | 'OCAutoStates' | 'AcroFormInteract' | 'Navigation' | 'Markup' | '3DMarkup' | 'Multimedia' | 'U3D' | 'PRC' | 'Action' | 'EnableJavaScripts' | 'Attachment' | 'AttachmentEditing' | 'Collection' | 'CollectionEditing' | 'DigSigValidation' | 'DigSig' | 'DigSigMDP' | 'RichMedia' | 'Geospatial2D' | 'Geospatial3D' | 'DPartInteract' | 'SeparationSimulation' | 'Transitions' | 'Encryption';
```

### PdfDocumentRequirementVersion

```text
type PdfDocumentRequirementVersion = string | Record<string, PdfRawValueDef>;
```

### PdfDocumentRequirementHandler

```text
type PdfDocumentRequirementHandler = {
  type: 'JS';
  script?: string;
} | {
  type: 'NoOp';
};
```

### PdfDocumentRequirement

```text
// A PDF 2.0 document requirement. Requirement handlers are retained, never executed.
interface PdfDocumentRequirement {
  type: PdfDocumentRequirementType;
  version?: PdfDocumentRequirementVersion;
  handlers?: PdfDocumentRequirementHandler | PdfDocumentRequirementHandler[];
  penalty?: number;
  /** Required only for the Encryption requirement. */
  encryption?: Record<string, PdfRawValueDef>;
  /** Used only by DigSig, DigSigValidation, and DigSigMDP requirements. */
  digitalSignature?: Record<string, PdfRawValueDef>;
}
```

### PdfStructureObjectReference

```text
// Indirect dictionary/stream owned by a structure element through an OBJR.
interface PdfStructureObjectReference {
  structureElementId: string;
  object: Extract<PdfRawValueDef, {
      kind: 'dictionary' | 'stream';
  }>;
  /** Page context written on the OBJR when the object belongs to one page. */
  pageIndex?: number;
}
```

### PdfViewerPreferences

```text
interface PdfViewerPreferences {
  hideToolbar?: boolean;
  hideMenubar?: boolean;
  hideWindowUI?: boolean;
  fitWindow?: boolean;
  centerWindow?: boolean;
  displayDocTitle?: boolean;
  nonFullScreenPageMode?: Extract<PdfPageMode, 'UseNone' | 'UseOutlines' | 'UseThumbs' | 'UseOC'>;
  direction?: 'L2R' | 'R2L';
  viewArea?: PdfPageBoundary;
  viewClip?: PdfPageBoundary;
  printArea?: PdfPageBoundary;
  printClip?: PdfPageBoundary;
  printScaling?: 'None' | 'AppDefault';
  duplex?: 'Simplex' | 'DuplexFlipShortEdge' | 'DuplexFlipLongEdge';
  pickTrayByPDFSize?: boolean;
  printPageRange?: number[];
  numCopies?: number;
}
```

### PdfCatalogModel

```text
// PDF 2.0 catalog dictionaries not owned by another dedicated backend option.
interface PdfCatalogModel {
  /** Catalog /URI dictionary. Base is kept as bytes; further entries are lossless. */
  uri?: {
      base?: Uint8Array;
      entries?: Record<string, PdfRawValueDef>;
  };
  /** Catalog /Lang, independent of whether the document is tagged. */
  language?: string;
  /** Catalog /SpiderInfo plus /Names /URLS and /IDS Web Capture database. */
  spiderInfo?: PdfWebCapture;
  /** Catalog /Extensions developer-extension declarations. */
  extensions?: PdfDeveloperExtensions;
  /** Catalog /MarkInfo dictionary. Tagged output forces /Marked true. */
  markInfo?: Record<string, PdfRawValueDef>;
  /** Catalog /Legal dictionary. */
  legal?: Record<string, PdfRawValueDef>;
  /** Catalog /Requirements array. */
  requirements?: PdfDocumentRequirement[];
  /** Catalog /Perms dictionary. */
  permissions?: Record<string, PdfRawValueDef>;
  /** Catalog trigger actions /AA. Actions are retained but never executed. */
  additionalActions?: Record<string, PdfActionDef>;
}
```

## Referenced definitions (no direct import)

### PdfMetadata

```text
interface PdfMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modDate?: Date;
  /** PDF Info /Trapped entry: true, false, or unknown trapping state. */
  trapped?: PdfTrappedState;
  /** Additional PDF Info dictionary entries. */
  custom?: Record<string, PdfInfoCustomValue>;
  /** Typed additions or an exact imported XMP packet. */
  xmp?: PdfXmpMetadata;
}
```

### PdfTrappedState

```text
// Document metadata (Info dict + XMP)
type PdfTrappedState = boolean | 'unknown';
```

## Referenced contracts

* [PdfWebCapture](attachments.md)
* [PdfDeveloperExtensions, PdfXmpMetadata](metadata.md)
* [PdfPageBoundary](pages.md)
* [PdfActionDef, PdfDestinationDef, PdfRawValueDef](../template/actions.md)
