---
type: reference
title: "Importer, pages and font resources"
description: "PdfImporter.open, importPage, rebuildPageDrawing, ImportedPage and PdfImportOptions."
package_version: "1.4.0"
---

# Importer, pages and font resources

Open once with credentials, then use a zero-based page index. Pass editing and paint options to importPage. Use rebuildPageDrawing for a one-page PDF without annotations. Font info needs conversion before layout.

[`tsreport-core`](../lookup.md) · [Reuse an existing PDF page](../../output/import.md)

## Runtime exports

### importPdfFilePages

Node.js only. Import from `tsreport-core/pdf-batch`. The promise returns the number of pages. Deliveries are serialized in completion order. Use the supplied zero-based index for storage. Keep the file immutable and stage writes until success. See [batch usage and memory limits](../../output/import.md).

```text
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

### PdfMissingGlyphError

```text
class PdfMissingGlyphError extends Error {
  readonly baseFont: string;
  readonly cid: number;
  constructor(baseFont: string, cid: number);
}
```

### PdfMissingFontProgramError

```text
class PdfMissingFontProgramError extends Error {
  readonly baseFont: string;
  readonly familyName: string;
  constructor(baseFont: string, familyName: string);
}
```

### PdfImporter

Use a stable, positional source for a large file. Reads are synchronous, at most 65,536 bytes and must be exact. Do not mutate previously returned bytes. Omit the source's `close` method for a borrowed handle. The importer closes an owned source if opening fails or when the caller closes the importer. Closing twice has no further effect. Previously returned pages remain usable.

The positional reader limits cached objects and decoded object streams to estimated budgets of 16 MiB and 8 MiB. Page and cross-reference indices grow with the document. A page, its fonts, compressed streams, masks and output images may exceed these cache budgets. Consume pages individually. Large Flate images converted to PNG use a sliding DEFLATE window and row strips when no explicit mask requires full-image processing.

```text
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

### PdfBatchOptions

Import the type from `tsreport-core/pdf-batch` in Node.js.

```text
interface PdfBatchOptions {
  /** Total admission budget in MiB. Reserve 1536 MiB per worker. */
  memoryBudgetMiB: number;
  /** Additional upper bound on the number of simultaneous conversions. */
  concurrency?: number;
  signal?: AbortSignal;
  importOptions?: Omit<PdfImportOptions, 'onProgress' | 'fontResolver' | 'pdfxOutputProfileResolver'>;
}
```

### PdfByteSource

```text
interface PdfByteSource {
  readonly length: number;
  read(offset: number, length: number): Uint8Array;
  close?(): void;
}
```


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

For dimensions only use `const [, , width, height] = input.importPageBoxes(index).mediaBox` on an open `PdfImporter`. This reads page geometry without importing page contents. The zero-based index selects the page. Close the importer after the last read.

`mediaBox` is normalized to `[0, 0, width, height]` in points. Both `importPageBoxes` and `importPage` apply `/UserUnit` and `/Rotate`. A 90° or 270° rotation exchanges width and height. Optional boxes use the same top-left coordinate space and contain `[left, top, right, bottom]`. Compute their width and height by subtraction. Use the media box for paper size even if a smaller crop box exists.

To reuse that paper size set [page.width and page.height](../../layout/bands.md#page-size-in-points) without a named size or orientation override.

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
  /** Whether annotation appearance streams are painted into imported page elements. Defaults to true. */
  includeAnnotationAppearances?: boolean;
  includeInvisibleText?: boolean;
  /** Converts imported shown text to glyph-outline paths. */
  outlineText?: boolean;
  /** Keep painted embedded text as coded PDF runs, with glyph paths for preview. Exclusive with outlineText. */
  preserveTextRuns?: boolean;
  /** Keep embedded text runs and decoded fields on glyph paths. Non-embedded text stays editable. */
  compositionText?: boolean;
  /** Keep original user-space paints on editable Form children. Implies preserveTextRuns. */
  preserveFormPaints?: boolean;
  /** Target raster resolution used to grid-fit Type 1 glyph outlines. */
  outlineDpi?: number;
  imageIdPrefix?: string;
  password?: string;
  /** X.509 certificate and private key for an Adobe.PubSec encrypted PDF. */
  recipient?: PubSecCredential;
  onProgress?: PdfImportProgressCallback;
  /** Resolves a font program when the PDF references a non-embedded font. */
  fontResolver?: PdfFontResolver;
  /** Resolves a registered PDF/X output condition to its ICC profile bytes. */
  pdfxOutputProfileResolver?: PdfXOutputProfileResolver;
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
  /** Reject missing glyphs when outlining text with this external program. */
  requireGlyphs?: boolean;
  data: Uint8Array;
  format: 'truetype' | 'type1' | 'cff' | 'opentype';
}
```

A resolver is called only for a font without an embedded program. Return null when the program is unavailable. Outlining text with an unresolved font throws `PdfMissingFontProgramError` with `baseFont` and the subset-prefix-stripped `familyName`. Selecting the font alone does not require an outline.

Set `requireGlyphs` to true to reject missing glyphs in the supplied program during outlining. `PdfMissingGlyphError` reports `baseFont` and `cid` (the byte code for a simple font or the CID for a composite font). Embedded fonts and other programs keep their existing missing-glyph behavior.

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

For [Node batch import](../../output/import.md), `memoryBudgetMiB` must be a safe integer ≥ 1536. The runtime requires the `node` export condition and the adjacent `pdf-page-worker.cjs` file.
