---
type: reference
title: "PDF backend and output settings"
description: "Construct with a fonts record, render once and collect toUint8Array after the document ends."
package_version: "1.0.3"
---

# PDF backend and output settings

Construct with a fonts record, render once and collect toUint8Array after the document ends. Use the linked option definitions for per-page, document and profile settings.

[Usage guide](../../output/pdf.md) · [Import rules](../lookup.md)

## Runtime exports

### PdfBackend

```text
class PdfBackend implements RenderBackend {
  constructor(options: PdfBackendOptions);
  beginDocument(): void;
  endDocument(): void;
  beginPage(width: number, height: number, options?: PdfPageOptions): void;
  endPage(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clip(x: number, y: number, width: number, height: number): void;
  clipPath(commands: Uint8Array, coords: Float32Array, fillRule?: 'nonzero' | 'evenodd'): void;
  setOpacity(opacity: number): void;
  setBlendMode(mode: BlendMode): void;
  setOverprint(fill: boolean, stroke: boolean, mode: OverprintMode): void;
  setRenderingIntent(intent: RenderingIntent): void;
  setTransparencyParameters(alphaIsShape: boolean | undefined, textKnockout: boolean | undefined): void;
  setDeviceParams(params: RenderDeviceParams): void;
  drawText(x: number, y: number, text: string, fontId: string, fontSize: number, color: string, options?: TextDrawOptions): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, lineWidth: number, color: string, dash?: number[]): void;
  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void;
  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void;
  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void;
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void;
  drawPdfSourceVector(source: RenderPdfSourceVector, options: PathPaintOptions): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, options?: ImageDrawOptions): void;
  drawSvg(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImageData(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void;
  drawImageAffine(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageDataAffine(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void;
  addAnnotation(pageIndex: number, annotation: LinkAnnotation): void;
  drawFormField(x: number, y: number, width: number, height: number, field: RenderFormField): void;
  beginContentGroup(): void;
  endContentGroup(): void;
  drawFormPaints(group: RenderGroup): boolean;
  beginPdfForm(form: PdfFormXObjectDef): void;
  endPdfForm(): void;
  beginSoftMask(type: 'luminosity' | 'alpha', width: number, height: number, backdrop?: [number, number, number], transferFunction?: 'Identity' | RenderTransferFunction, x?: number, y?: number, colorSpace?: PdfProcessColorSpaceDef, isolated?: boolean, knockout?: boolean, pdfSource?: FrameSoftMaskDef['pdfSource']): void;
  endSoftMask(): void;
  beginTransparencyGroup(width: number, height: number, options: TransparencyGroupOptions): void;
  endTransparencyGroup(): void;
  setBookmarks(bookmarks: BookmarkEntry[]): void;
  setAnchors(anchors: AnchorEntry[]): void;
  setImages(images: Record<string, string | Uint8Array>): void;
  setTagged(lang?: string, roleMap?: Record<string, string>, namespaces?: StructureNamespace[], pronunciationLexiconFileIndexes?: number[]): void;
  beginTaggedContent(tag: StructureTag): void;
  endTaggedContent(): void;
  beginOptionalContent(group: RenderOptionalContent): void;
  endOptionalContent(): void;
  /** Get the finished PDF binary */
  toUint8Array(): Uint8Array;
}
```

## Type-only exports

### PdfBackendOptions

```text
interface PdfBackendOptions {
  /** fontId → Font mapping */
  fonts: Record<string, Font>;
  /** Requested PDF header version. PDF 2.0-only features raise this automatically. */
  pdfVersion?: '1.4' | '1.5' | '1.6' | '1.7' | '2.0';
  /** Encryption options (password protection) */
  encryption?: PdfEncryptionOptions;
  /** X.509 certificate encryption through the Adobe.PubSec security handler. */
  publicKeyEncryption?: PdfPubSecEncryptionOptions;
  /** Streams explicitly routed through the /Identity crypt filter. */
  identityCryptFilter?: {
      metadata?: boolean;
      embeddedFiles?: string[];
  };
  /** Image resources (imageId → base64/data URI string or binary) */
  images?: Record<string, string | Uint8Array>;
  /** Per-page PDF dictionaries consumed by this backend in page order. */
  pageOptions?: readonly PdfPageOptions[];
  /** Document metadata */
  metadata?: PdfMetadata;
  optionalContentProperties?: PdfOptionalContentPropertiesDef;
  /** Catalog /PageMode. */
  pageMode?: PdfPageMode;
  /** Catalog /PageLayout. */
  pageLayout?: PdfPageLayout;
  /** Catalog /ViewerPreferences dictionary. */
  viewerPreferences?: PdfViewerPreferences;
  /** Remaining typed/lossless Catalog dictionaries. */
  catalog?: PdfCatalogModel;
  /** Catalog /OutputIntents. Owned automatically when PDF/A or PDF/X output is requested. */
  outputIntents?: PdfOutputIntent[];
  /** Catalog /PageLabels number tree. */
  pageLabels?: PdfPageLabel[];
  /** Compatibility page-range list, normalized to one child group below a root node. */
  documentParts?: PdfDocumentPart[];
  /** Arbitrarily deep PDF 2.0 document-part hierarchy. */
  documentPartHierarchy?: PdfDocumentPartHierarchy;
  /** Catalog /OpenAction destination. */
  openAction?: PdfOpenAction;
  /** Catalog /OpenAction action dictionary. Mutually exclusive with openAction. */
  documentOpenAction?: PdfActionDef;
  /** Catalog destination name tree entries. */
  namedDestinations?: PdfNamedDestination[];
  /** Additional Catalog /Names trees not owned by a dedicated option. */
  nameTrees?: Record<string, PdfNameTreeEntry[]>;
  /** Additional catalog number trees not owned by a dedicated option. */
  numberTrees?: Record<string, PdfNumberTreeEntry[]>;
  /** Catalog /Names /JavaScript action entries. */
  javaScript?: PdfJavaScriptAction[];
  /** Catalog /Names /EmbeddedFiles entries. */
  embeddedFiles?: PdfEmbeddedFile[];
  /** Catalog /Collection dictionary. */
  collection?: PdfCollection;
  /** Catalog /Threads article thread dictionaries. */
  articleThreads?: PdfArticleThread[];
  /** Page annotation dictionaries other than hyperlinks and AcroForm widgets. */
  annotations?: PdfAnnotation[];
  /** XML Forms Architecture data in the AcroForm /XFA entry (Annex K). */
  xfa?: PdfXfa;
  /** Non-annotation indirect objects connected to structure elements by OBJR. */
  structureObjects?: PdfStructureObjectReference[];
  /** PDF/A conformance level */
  pdfaConformance?: PdfAConformance;
  pdfxConformance?: PdfXConformance;
  /** PDF/X OutputIntent profile; the same profile drives all content conversion. */
  pdfxOutputProfile?: PdfXOutputProfile;
  /** Content color management: 'srgb-icc' wraps every RGB content color in an ICCBased sRGB color space (cs/scn) instead of DeviceRGB operators. */
  colorProfile?: 'srgb-icc';
  /** PNG/WebP/AVIF decoder implementation (default: pure TypeScript, PNG only) */
  rasterImageDecoder?: RasterImageDecoder;
  standardFonts?: Record<string, string>;
}
```

## Referenced contracts

* [RasterImageDecoder](../assets/modern.md)
* [Font](../fonts/face.md)
* [PdfAnnotation](../pdf/annotations.md)
* [PdfCollection, PdfEmbeddedFile](../pdf/attachments.md)
* [PdfArticleThread, PdfCatalogModel, PdfDocumentPart, PdfDocumentPartHierarchy, PdfJavaScriptAction, PdfMetadata, PdfNameTreeEntry, PdfNamedDestination, PdfNumberTreeEntry, PdfOpenAction, PdfPageLayout, PdfPageMode, PdfStructureObjectReference, PdfViewerPreferences](../pdf/catalog.md)
* [PdfXfa](../pdf/forms.md)
* [PdfAConformance, PdfOutputIntent, PdfPageLabel, PdfPageOptions, PdfXConformance, PdfXOutputProfile](../pdf/pages.md)
* [AnchorEntry, BookmarkEntry, ImageDrawOptions, LinkAnnotation, PathPaintOptions, RectDrawOptions, ShapeDrawOptions, TextDrawOptions, TransparencyGroupOptions](backend.md)
* [RenderDeviceParams, RenderTransferFunction](device.md)
* [RenderFormField, RenderPdfSourceVector](shapes.md)
* [StructureNamespace, StructureTag](tags.md)
* [BlendMode, OverprintMode, RenderGroup, RenderOptionalContent, RenderingIntent](tree.md)
* [PdfEncryptionOptions, PdfPubSecEncryptionOptions](../signatures/encryption.md)
* [PdfActionDef](../template/actions.md)
* [PdfProcessColorSpaceDef](../template/colors.md)
* [FrameSoftMaskDef, PdfFormXObjectDef](../template/graphics.md)
* [PdfOptionalContentPropertiesDef](../template/layers.md)
