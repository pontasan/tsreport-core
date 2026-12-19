---
type: reference
title: "Importer, pages and font resources"
description: "Use PdfImporter.open for reusable parsing and importPage for a zero-based page."
package_version: "1.0.3"
---

# Importer, pages and font resources

Use PdfImporter.open for reusable parsing and importPage for a zero-based page. Inspect other document structures separately. Match each imported style to a usable font before editing.

[Usage guide](../../output/import.md) · [Import rules](../lookup.md)

## Runtime exports

### normalizePdfEmbeddedFont

```text
function normalizePdfEmbeddedFont(info: Readonly<ImportedFontInfo>): Uint8Array | null;
```

### PdfImporter

```text
class PdfImporter {
  static open(bytes: Uint8Array, options?: Pick<PdfImportOptions, 'password' | 'recipient' | 'onProgress'>): PdfImporter;
  get pageCount(): number;
  /** Recompile the page's PDF drawing program without converting it to editable report elements. Excludes annotations, interactive features and document-level metadata. */
  rebuildPageDrawing(pageIndex: number): {
      pdf: Uint8Array;
      operations: number;
      streams: number;
  };
  importPage(pageIndex: number, options?: PdfImportOptions): ImportedPage;
  importOutlines(): ImportedOutlineNode[];
  /** Embedded files from the catalog /Names /EmbeddedFiles name tree, decoded and paired with their /AFRelationship (round-trips PdfBackend embeddedFiles). */
  importEmbeddedFiles(): ImportedEmbeddedFile[];
  /** Leaf page ranges from the catalog document-part hierarchy in depth-first order. */
  importDocumentParts(): ImportedDocumentPart[];
  /** Complete ISO 32000-2 document-part hierarchy, including grouping and root metadata. */
  importDocumentPartHierarchy(): ImportedDocumentPartHierarchy | undefined;
  /** The catalog /Threads article threads (round-trips PdfBackend articleThreads): thread info plus beads in /N-chain order, bead rectangles in report top-left coordinates. */
  importArticleThreads(): ImportedArticleThread[];
  /** The trailer /Info document metadata (round-trips PdfBackend metadata). Returns null when the document has no Info dictionary. */
  importMetadata(): ImportedMetadata | null;
  /** Validates and parses the Catalog document-level /Metadata XMP stream. */
  importXmpMetadata(): ParsedPdfXmpMetadata | null;
  /** The catalog /PageMode and /PageLayout display settings (round-trips PdfBackend pageMode/pageLayout). Absent entries stay undefined. */
  importPageDisplay(): {
      pageMode?: string;
      pageLayout?: string;
  };
  /** Imports Catalog URI/Lang/SpiderInfo/MarkInfo/Legal/Requirements/Perms/AA. */
  importCatalogModel(): ImportedCatalogModel;
  /** The catalog /ViewerPreferences dictionary (round-trips PdfBackend viewerPreferences). Returns null when the catalog has none. */
  importViewerPreferences(): ImportedViewerPreferences | null;
  importPageBoxes(pageIndex: number): ImportedPageBoxes;
  /** Imports presentation and preservation entries from one page dictionary. Actions are retained as data and are never executed by the importer. */
  importPageProperties(pageIndex: number): ImportedPageProperties;
  /** Annotations on a page as typed data (subtype, rectangle in report top-left coordinates, and common entries), round-tripping PdfBackend annotations. */
  importAnnotations(pageIndex: number, options?: Pick<PdfImportOptions, 'fontResolver'>): ImportedAnnotation[];
  /** Imports the /RO Form XObject used after applying one Redact annotation. */
  importRedactionAppearance(pageIndex: number, sourceIndex: number, options?: Pick<PdfImportOptions, 'fontResolver' | 'includeInvisibleText' | 'outlineText' | 'outlineDpi' | 'imageIdPrefix' | 'pdfxOutputProfileResolver'>): ImportedRedactionAppearance | null;
  /** The catalog /Collection dictionary (round-trips PdfBackend collection): portable-collection schema fields, initial document, and view mode. */
  importCollection(): ImportedCollection | null;
  /** All legacy and name-tree destinations with page references normalized to page indices. */
  importNamedDestinations(): ImportedNamedDestination[];
  /** Parse and resolve all ISO 32000-2 Annex O parameters against this PDF. */
  resolveFragmentIdentifier(value: string): PdfResolvedFragmentIdentifier;
  /** Imports and flattens one Catalog /Names name tree in key order. */
  importNameTree(name: string): ImportedNameTreeEntry[];
  /** Imports and flattens a catalog number tree in numeric key order. */
  importNumberTree(name: string): ImportedNumberTreeEntry[];
  /** The catalog /OpenAction destination (round-trips PdfBackend openAction): the 0-based page and, when present, the destination y in report top-left coordinates. Returns null when absent or a non-GoTo action. */
  importOpenAction(): {
      pageIndex: number;
      y?: number;
  } | null;
  /** Catalog /OpenAction as a complete action tree; destination arrays return null. */
  importOpenActionModel(): PdfActionDef | null;
  /** Document-level JavaScript from the catalog /Names /JavaScript name tree (round-trips PdfBackend javaScript), sorted by name. */
  importJavaScript(): ImportedJavaScript[];
  /** Page labels from the catalog /PageLabels number tree (round-trips PdfBackend pageLabels), sorted by starting page index. */
  importPageLabels(): ImportedPageLabel[];
  /** Document-level associated files from the catalog /AF array (PDF 2.0 §7.11.4). Each entry is a file specification with an /AFRelationship; round-trips PdfBackend embedded files that carry a relationship. */
  importAssociatedFiles(): ImportedEmbeddedFile[];
  /** Imports the Tagged PDF logical structure tree: /StructTreeRoot with nested structure elements, marked-content references resolved to 0-based page indices and /RoleMap-mapped standard roles. */
  importStructureTree(): ImportedStructureNode[];
  /** Extracts marked-content Artifact property lists from page and Form streams. */
  importMarkedContentArtifacts(pageIndex?: number): ImportedMarkedContentArtifact[];
  /** Imports the complete document-level structure dictionaries and hierarchy. */
  importStructureModel(): ImportedStructureModel | null;
  /** Imports interactive form (AcroForm) field values: the /Fields tree with inherited /FT and /V per ISO 32000 12.7.3, values decoded to text. */
  importFormFields(): ImportedFormField[];
  /** Imports and validates the complete AcroForm /XFA XDP representation. */
  importXfa(): PdfXfa | null;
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
  /** Parsed coordinate and measurement semantics for /VP entries containing /Measure or /PtData. */
  measurementViewports?: PdfMeasurementViewport[];
  additionalActions?: Record<string, PdfRawValueDef>;
  /** Page trigger actions as typed, non-executable action trees. */
  additionalActionModels?: Record<string, PdfActionDef>;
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
  /** Named text styles referenced by staticText elements (font family / size / weight) */
  styles: StyleDef[];
  /** Page dictionary semantics that are not represented by rendered elements. */
  pageProperties: ImportedPageProperties;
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
