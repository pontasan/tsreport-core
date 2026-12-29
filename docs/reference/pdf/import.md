---
type: reference
title: "Importer, pages and font resources"
description: "PdfImporter.open, importPage, rebuildPageDrawing, ImportedPage and PdfImportOptions."
package_version: "1.1.0"
---

# Importer, pages and font resources

Open once with credentials, then use a zero-based page index. Pass editing and paint options to importPage. Use rebuildPageDrawing for a one-page PDF without annotations. Font info needs conversion before layout.

[`tsreport-core`](../lookup.md) · [Reuse an existing PDF page](../../output/import.md)

## Runtime exports

### importPdfFilePages

Node.js only. Import from `tsreport-core/pdf-batch`. The promise returns the number of pages. Deliveries are serialized in completion order. Use the supplied zero-based index for storage. Keep the file immutable and stage writes until success. See [batch usage and memory limits](../../output/import.md).

```ts
interface PdfBatchOptions {
  memoryBudgetMiB: number
  concurrency?: number
  signal?: AbortSignal
  importOptions?: Omit<PdfImportOptions, 'onProgress' | 'fontResolver' | 'pdfxOutputProfileResolver'>
}
function importPdfFilePages(
  path: string,
  options: PdfBatchOptions,
  consume: (page: ImportedPage, index: number, pageCount: number) => void | Promise<void>,
): Promise<number>
```

### normalizePdfEmbeddedFont

```text
function normalizePdfEmbeddedFont(info: Readonly<ImportedFontInfo>): Uint8Array | null;
```

### PdfImporter

Use a stable, positional source for a large file. Reads are synchronous, at most 65,536 bytes and must be exact. Do not mutate previously returned bytes. Omit the source's `close` method for a borrowed handle. The importer closes an owned source if opening fails or when the caller closes the importer. Closing twice has no further effect. Previously returned pages remain usable.

The positional reader limits cached objects and decoded object streams to estimated budgets of 16 MiB and 8 MiB. Page and cross-reference indices grow with the document. A page, its fonts, compressed streams, masks and output images may exceed these cache budgets. Consume pages individually. Large Flate images converted to PNG use a sliding DEFLATE window and row strips when no explicit mask requires full-image processing.

```text
interface PdfByteSource {
  readonly length: number
  read(offset: number, length: number): Uint8Array
  close?(): void
}

class PdfImporter {
  static open(bytes: Uint8Array | PdfByteSource, options?: Pick<PdfImportOptions, 'password' | 'recipient' | 'onProgress'>): PdfImporter;
  get pageCount(): number;
  close(): void;
  /** Recompile the page's PDF drawing program without converting it to editable report elements. Excludes annotations, interactive features and document-level metadata. */
  rebuildPageDrawing(pageIndex: number): {
    pdf: Uint8Array;
    operations: number;
    streams: number;
  };
  importPage(pageIndex: number, options?: PdfImportOptions): ImportedPage;
  importOutlines(): ImportedOutlineNode[];
  importEmbeddedFiles(): ImportedEmbeddedFile[]; // Embedded files from the catalog /Names /EmbeddedFiles name tree, decoded and paired with their /AFRelationship (round-trips PdfBackend embeddedFiles).
  importDocumentParts(): ImportedDocumentPart[]; // Leaf page ranges from the catalog document-part hierarchy in depth-first order.
  importDocumentPartHierarchy(): ImportedDocumentPartHierarchy | undefined; // Complete ISO 32000-2 document-part hierarchy, including grouping and root metadata.
  importArticleThreads(): ImportedArticleThread[]; // The catalog /Threads article threads (round-trips PdfBackend articleThreads): thread info plus beads in /N-chain order, bead rectangles in report top-left coordinates.
  importMetadata(): ImportedMetadata | null; // The trailer /Info document metadata (round-trips PdfBackend metadata). Returns null when the document has no Info dictionary.
  importXmpMetadata(): ParsedPdfXmpMetadata | null; // Validates and parses the Catalog document-level /Metadata XMP stream.
  /** The catalog /PageMode and /PageLayout display settings (round-trips PdfBackend pageMode/pageLayout). Absent entries stay undefined. */
  importPageDisplay(): {
    pageMode?: string;
    pageLayout?: string;
  };
  importCatalogModel(): ImportedCatalogModel; // Imports Catalog URI/Lang/SpiderInfo/MarkInfo/Legal/Requirements/Perms/AA.
  importViewerPreferences(): ImportedViewerPreferences | null; // The catalog /ViewerPreferences dictionary (round-trips PdfBackend viewerPreferences). Returns null when the catalog has none.
  importPageBoxes(pageIndex: number): ImportedPageBoxes;
  importPageProperties(pageIndex: number): ImportedPageProperties; // Imports presentation and preservation entries from one page dictionary. Actions are retained as data and are never executed by the importer.
  importAnnotations(pageIndex: number, options?: Pick<PdfImportOptions, 'fontResolver'>): ImportedAnnotation[]; // Annotations on a page as typed data (subtype, rectangle in report top-left coordinates, and common entries), round-tripping PdfBackend annotations.
  importRedactionAppearance(pageIndex: number, sourceIndex: number, options?: Pick<PdfImportOptions, 'fontResolver' | 'includeInvisibleText' | 'outlineText' | 'outlineDpi' | 'imageIdPrefix' | 'pdfxOutputProfileResolver'>): ImportedRedactionAppearance | null; // Imports the /RO Form XObject used after applying one Redact annotation.
  importCollection(): ImportedCollection | null; // The catalog /Collection dictionary (round-trips PdfBackend collection): portable-collection schema fields, initial document, and view mode.
  importNamedDestinations(): ImportedNamedDestination[]; // All legacy and name-tree destinations with page references normalized to page indices.
  resolveFragmentIdentifier(value: string): PdfResolvedFragmentIdentifier; // Parse and resolve all ISO 32000-2 Annex O parameters against this PDF.
  importNameTree(name: string): ImportedNameTreeEntry[]; // Imports and flattens one Catalog /Names name tree in key order.
  importNumberTree(name: string): ImportedNumberTreeEntry[]; // Imports and flattens a catalog number tree in numeric key order.
  /** The catalog /OpenAction destination (round-trips PdfBackend openAction): the 0-based page and, when present, the destination y in report top-left coordinates. Returns null when absent or a non-GoTo action. */
  importOpenAction(): {
    pageIndex: number;
    y?: number;
  } | null;
  importOpenActionModel(): PdfActionDef | null; // Catalog /OpenAction as a complete action tree; destination arrays return null.
  importJavaScript(): ImportedJavaScript[]; // Document-level JavaScript from the catalog /Names /JavaScript name tree (round-trips PdfBackend javaScript), sorted by name.
  importPageLabels(): ImportedPageLabel[]; // Page labels from the catalog /PageLabels number tree (round-trips PdfBackend pageLabels), sorted by starting page index.
  importAssociatedFiles(): ImportedEmbeddedFile[]; // Document-level associated files from the catalog /AF array (PDF 2.0 §7.11.4). Each entry is a file specification with an /AFRelationship; round-trips PdfBackend embedded files that carry a relationship.
  importStructureTree(): ImportedStructureNode[]; // Imports the Tagged PDF logical structure tree: /StructTreeRoot with nested structure elements, marked-content references resolved to 0-based page indices and /RoleMap-mapped standard roles.
  importMarkedContentArtifacts(pageIndex?: number): ImportedMarkedContentArtifact[]; // Extracts marked-content Artifact property lists from page and Form streams.
  importStructureModel(): ImportedStructureModel | null; // Imports the complete document-level structure dictionaries and hierarchy.
  importFormFields(): ImportedFormField[]; // Imports interactive form (AcroForm) field values: the /Fields tree with inherited /FT and /V per ISO 32000 12.7.3, values decoded to text.
  importXfa(): PdfXfa | null; // Imports and validates the complete AcroForm /XFA XDP representation.
}
```

### getPdfPageCount

```text
function getPdfPageCount(bytes: Uint8Array, options?: Pick<PdfImportOptions, 'password'>): number;
```

### importPdfPage

```text
function importPdfPage(bytes: Uint8Array, pageIndex: number, options?: PdfImportOptions): ImportedPage;
```

### pdfStringToText

```text
function pdfStringToText(value: PdfString): string;
```

### parsePdfDateText

```text
function parsePdfDateText(text: string, label?: string): Date;
```

## Type-only exports

### ImportedMathMlStructureNode

```text
interface ImportedMathMlStructureNode {
  name: string;
  text?: string;
  attributes?: Record<string, string>;
  children: ImportedMathMlStructureNode[];
}
```

### ImportedPageProperties

```text
interface ImportedPageProperties {
  boxes: ImportedPageBoxes;
  userUnit: number;
  rotate: 0 | 90 | 180 | 270;
  contentStreamCount: number;
  tabs?: 'R' | 'C' | 'S';
  duration?: number;
  transition?: PdfPageTransitionDef;
  viewports?: Record<string, PdfRawValueDef>[];
  measurementViewports?: PdfMeasurementViewport[]; // Parsed coordinate and measurement semantics for /VP entries containing /Measure or /PtData.
  additionalActions?: Record<string, PdfRawValueDef>;
  additionalActionModels?: Record<string, PdfActionDef>; // Page trigger actions as typed, non-executable action trees.
  metadata?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  pieceInfo?: Record<string, PdfRawValueDef>;
  lastModified?: PdfRawValueDef;
  separationInfo?: PdfSeparationInfo;
  transparencyGroup?: PdfPageTransparencyGroup;
}
```

### ImportedPageBoxes

```text
// Page boundary boxes in report top-left coordinates, each as [x1, y1, x2, y2]. mediaBox always equals [0, 0, pageWidth, pageHeight]; the others are present only when the page declares them.
interface ImportedPageBoxes {
  mediaBox: [number, number, number, number];
  cropBox?: [number, number, number, number];
  bleedBox?: [number, number, number, number];
  trimBox?: [number, number, number, number];
  artBox?: [number, number, number, number];
}
```

### ImportedPage

```text
interface ImportedPage {
  width: number;
  height: number;
  elements: ElementDef[];
  images: Record<string, Uint8Array>;
  fonts: ImportedFontInfo[];
  styles: StyleDef[]; // Named text styles referenced by staticText elements (font family / size / weight)
  pageProperties: ImportedPageProperties; // Page dictionary semantics that are not represented by rendered elements.
  optionalContentProperties?: PdfOptionalContentPropertiesDef;
}
```

### ImportedFontInfo

```text
interface ImportedFontInfo {
  baseFont: string;
  familyName: string;
  subtype: string;
  flags: number;
  italic: boolean;
  serif: boolean;
  fixedPitch: boolean;
  bold: boolean;
  fontFile?: Uint8Array;
  fontFileFormat?: 'truetype' | 'type1' | 'cff' | 'opentype';
}
```

### PdfImportOptions

```text
interface PdfImportOptions {
  annotationIntent?: 'screen' | 'print';
  includeAnnotationAppearances?: boolean; // Whether annotation appearance streams are painted into imported page elements. Defaults to true.
  includeInvisibleText?: boolean;
  outlineText?: boolean; // Converts imported shown text to glyph-outline paths.
  preserveTextRuns?: boolean; // Keep painted embedded text as coded PDF runs, with glyph paths for preview. Exclusive with outlineText.
  preserveFormPaints?: boolean; // Keep original user-space paints on editable Form children. Implies preserveTextRuns.
  outlineDpi?: number; // Target raster resolution used to grid-fit Type 1 glyph outlines.
  imageIdPrefix?: string;
  password?: string;
  recipient?: PubSecCredential; // X.509 certificate and private key for an Adobe.PubSec encrypted PDF.
  onProgress?: PdfImportProgressCallback;
  fontResolver?: PdfFontResolver; // Resolves a font program when the PDF references a non-embedded font.
  pdfxOutputProfileResolver?: PdfXOutputProfileResolver; // Resolves a registered PDF/X output condition to its ICC profile bytes.
  optionalContentContext?: {
    event?: 'View' | 'Print' | 'Export';
    zoom?: number;
    language?: string;
    user?: {
      individual?: string;
      title?: string;
      organization?: string;
    };
  };
}
```

### PdfImportProgress

```text
interface PdfImportProgress {
  stage: PdfImportProgressStage;
  pageIndex?: number;
  done: number;
  total: number;
}
```

### PdfImportProgressCallback

```text
type PdfImportProgressCallback = (progress: PdfImportProgress) => void;
```

### PdfImportProgressStage

```text
type PdfImportProgressStage = 'open-parse' | 'open-pages' | 'open-complete' | 'page-contents' | 'page-interpret' | 'page-annotations' | 'page-complete';
```

### PdfFontResolver

```text
type PdfFontResolver = (font: Readonly<ImportedFontInfo>) => PdfResolvedFontProgram | null;
```

### PdfResolvedFontProgram

```text
interface PdfResolvedFontProgram {
  data: Uint8Array;
  format: 'truetype' | 'type1' | 'cff' | 'opentype';
}
```

## Referenced contracts

* [PdfXfa](forms.md)
* [PdfResolvedFragmentIdentifier](fragments.md)
* [ImportedArticleThread, ImportedCatalogModel, ImportedCollection, ImportedDocumentPart, ImportedDocumentPartHierarchy, ImportedEmbeddedFile, ImportedJavaScript, ImportedMetadata, ImportedNameTreeEntry, ImportedNamedDestination, ImportedNumberTreeEntry, ImportedOutlineNode, ImportedPageLabel, ImportedViewerPreferences](import-catalog.md)
* [ImportedAnnotation, ImportedFormField, ImportedRedactionAppearance](import-forms.md)
* [ImportedMarkedContentArtifact, ImportedStructureModel, ImportedStructureNode](import-tags.md)
* [PdfMeasurementViewport](measurement.md)
* [ParsedPdfXmpMetadata, PdfXOutputProfileResolver](metadata.md)
* [PdfString](objects.md)
* [PdfPageTransparencyGroup, PdfSeparationInfo](pages.md)
* [PubSecCredential](../signatures/encryption.md)
* [PdfActionDef, PdfRawValueDef](../template/actions.md)
* [ElementDef](../template/elements.md)
* [PdfPageTransitionDef](../template/graphics.md)
* [PdfOptionalContentPropertiesDef](../template/layers.md)
* [StyleDef](../template/text.md)
