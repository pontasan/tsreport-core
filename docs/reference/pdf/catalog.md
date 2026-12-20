---
type: reference
title: "Catalog, navigation, pages and output profiles"
description: "PdfCatalogModel, PdfPageMode, destinations, metadata and document parts."
package_version: "1.1.0"
---

# Catalog, navigation, pages and output profiles

Put document settings on PdfBackendOptions. Set either openAction or documentOpenAction. Assign destinations and part ranges after fixing page order.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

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
  startPage?: number; // First page index (0-based, inclusive). Required on a leaf node.
  endPage?: number; // Last page index (0-based, inclusive). Omitted when equal to startPage.
  metadata?: Record<string, PdfDocumentPartMetadataValue>; // Document-part metadata written as the /DPart /DPM dictionary.
  children?: PdfDocumentPart[][]; // Immediate descendants, grouped exactly as the PDF /DParts array of arrays.
}
```

### PdfDocumentPartHierarchy

```text
// Complete PDF 2.0 document-part hierarchy rooted at DPartRootNode.
interface PdfDocumentPartHierarchy {
  root: PdfDocumentPart;
  nodeNameList?: string[]; // DPM key names that identify nodes at successive hierarchy levels.
  recordLevel?: number; // Zero-based hierarchy level whose DPM is a document record.
}
```

### PdfDestinationFit

```text
type PdfDestinationFit = 'XYZ' | 'Fit' | 'FitH' | 'FitV' | 'FitR' | 'FitB' | 'FitBH' | 'FitBV';
```

### PdfOpenAction

```text
interface PdfOpenAction {
  pageIndex: number; // Zero-based page index.
  fit: PdfDestinationFit; // PDF destination fit mode. Coordinates use report top-left user space.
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
  name: string; // Name used in the JavaScript name tree.
  script: string; // JavaScript source stored in the action dictionary /JS entry.
}
```

### PdfArticleInfo

```text
interface PdfArticleInfo extends PdfMetadata {
  title?: string; // Article title stored in the thread information dictionary.
  author?: string; // Article author stored in the thread information dictionary.
  subject?: string; // Article subject stored in the thread information dictionary.
  keywords?: string; // Article keywords stored in the thread information dictionary.
}
```

### PdfArticleBead

```text
interface PdfArticleBead {
  pageIndex: number; // Zero-based page index containing this bead rectangle.
  x: number; // Bead rectangle in report top-left user coordinates.
  y: number;
  width: number;
  height: number;
}
```

### PdfArticleThread

```text
interface PdfArticleThread {
  info?: PdfArticleInfo; // Optional PDF thread information dictionary.
  beads: PdfArticleBead[]; // Ordered article beads. The generated /N and /V links form a closed chain.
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
  encryption?: Record<string, PdfRawValueDef>; // Required only for the Encryption requirement.
  digitalSignature?: Record<string, PdfRawValueDef>; // Used only by DigSig, DigSigValidation, and DigSigMDP requirements.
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
  pageIndex?: number; // Page context written on the OBJR when the object belongs to one page.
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
  language?: string; // Catalog /Lang, independent of whether the document is tagged.
  spiderInfo?: PdfWebCapture; // Catalog /SpiderInfo plus /Names /URLS and /IDS Web Capture database.
  extensions?: PdfDeveloperExtensions; // Catalog /Extensions developer-extension declarations.
  markInfo?: Record<string, PdfRawValueDef>; // Catalog /MarkInfo dictionary. Tagged output forces /Marked true.
  legal?: Record<string, PdfRawValueDef>; // Catalog /Legal dictionary.
  requirements?: PdfDocumentRequirement[]; // Catalog /Requirements array.
  permissions?: Record<string, PdfRawValueDef>; // Catalog /Perms dictionary.
  additionalActions?: Record<string, PdfActionDef>; // Catalog trigger actions /AA. Actions are retained but never executed.
}
```

## Referenced definitions (no direct import)

### PdfMetadata (local to PdfBackendOptions)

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
  trapped?: PdfTrappedState; // PDF Info /Trapped entry: true, false, or unknown trapping state.
  custom?: Record<string, PdfInfoCustomValue>; // Additional PDF Info dictionary entries.
  xmp?: PdfXmpMetadata; // Typed additions or an exact imported XMP packet.
}
```

### PdfTrappedState (local to PdfMetadata)

```text
// Document metadata (Info dict + XMP)
type PdfTrappedState = boolean | 'unknown';
```

## Referenced contracts

* [PdfWebCapture](attachments.md)
* [PdfDeveloperExtensions, PdfXmpMetadata](metadata.md)
* [PdfPageBoundary](pages.md)
* [PdfActionDef, PdfDestinationDef, PdfRawValueDef](../template/actions.md)
