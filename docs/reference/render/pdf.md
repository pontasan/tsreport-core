---
type: reference
title: "PDF backend and output settings"
description: "PdfBackendOptions, PDF resources, catalog and toUint8Array."
package_version: "1.4.0"
---

# PDF backend and output settings

Create one PdfBackend per document with a fonts record. Call render(doc, backend) before backend.toUint8Array(). Use renderToPdf for a single call.

[`tsreport-core`](../lookup.md) · [PDF export and options](../../output/pdf.md)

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
  toUint8Array(): Uint8Array; // Get the finished PDF binary
}
```

## Type-only exports

### PdfBackendOptions

Keep the required `fonts` record. A text element using `pdfFontMode: "reference"` still requires its `Font` for metrics. For Standard-14 output `standardFonts` maps IDs to standard names and takes precedence over `fonts`. A mapped ID needs no binary. For Standard-14 only, supply `fonts: {}`. Use embedded fonts for wider character coverage and conformance output.

```text
interface PdfBackendOptions {
  fonts: Record<string, Font>; // fontId → Font mapping
  pdfVersion?: '1.4' | '1.5' | '1.6' | '1.7' | '2.0'; // Requested PDF header version. PDF 2.0-only features raise this automatically.
  encryption?: PdfEncryptionOptions; // Encryption options (password protection)
  publicKeyEncryption?: PdfPubSecEncryptionOptions; // X.509 certificate encryption through the Adobe.PubSec security handler.
  /** Streams explicitly routed through the /Identity crypt filter. */
  identityCryptFilter?: {
    metadata?: boolean;
    embeddedFiles?: string[];
  };
  images?: Record<string, string | Uint8Array>; // Image resources (imageId → base64/data URI string or binary)
  pageOptions?: readonly PdfPageOptions[]; // Per-page PDF dictionaries consumed by this backend in page order.
  metadata?: PdfMetadata;
  optionalContentProperties?: PdfOptionalContentPropertiesDef;
  pageMode?: PdfPageMode; // Catalog /PageMode.
  pageLayout?: PdfPageLayout; // Catalog /PageLayout.
  viewerPreferences?: PdfViewerPreferences; // Catalog /ViewerPreferences dictionary.
  catalog?: PdfCatalogModel; // Remaining typed/lossless Catalog dictionaries.
  outputIntents?: PdfOutputIntent[]; // Catalog /OutputIntents. Owned automatically when PDF/A or PDF/X output is requested.
  pageLabels?: PdfPageLabel[]; // Catalog /PageLabels number tree.
  documentParts?: PdfDocumentPart[]; // Compatibility page-range list, normalized to one child group below a root node.
  documentPartHierarchy?: PdfDocumentPartHierarchy; // Arbitrarily deep PDF 2.0 document-part hierarchy.
  openAction?: PdfOpenAction; // Catalog /OpenAction destination.
  documentOpenAction?: PdfActionDef; // Catalog /OpenAction action dictionary. Mutually exclusive with openAction.
  namedDestinations?: PdfNamedDestination[]; // Catalog destination name tree entries.
  nameTrees?: Record<string, PdfNameTreeEntry[]>; // Additional Catalog /Names trees not owned by a dedicated option.
  numberTrees?: Record<string, PdfNumberTreeEntry[]>; // Additional catalog number trees not owned by a dedicated option.
  javaScript?: PdfJavaScriptAction[]; // Catalog /Names /JavaScript action entries.
  embeddedFiles?: PdfEmbeddedFile[]; // Catalog /Names /EmbeddedFiles entries.
  collection?: PdfCollection; // Catalog /Collection dictionary.
  articleThreads?: PdfArticleThread[]; // Catalog /Threads article thread dictionaries.
  annotations?: PdfAnnotation[]; // Page annotation dictionaries other than hyperlinks and AcroForm widgets.
  xfa?: PdfXfa; // XML Forms Architecture data in the AcroForm /XFA entry (Annex K).
  structureObjects?: PdfStructureObjectReference[]; // Non-annotation indirect objects connected to structure elements by OBJR.
  pdfaConformance?: PdfAConformance; // PDF/A conformance level
  pdfxConformance?: PdfXConformance;
  pdfxOutputProfile?: PdfXOutputProfile; // PDF/X OutputIntent profile; the same profile drives all content conversion.
  colorProfile?: 'srgb-icc'; // Content color management: 'srgb-icc' wraps every RGB content color in an ICCBased sRGB color space (cs/scn) instead of DeviceRGB operators.
  rasterImageDecoder?: RasterImageDecoder; // PNG/WebP/AVIF decoder implementation (default: pure TypeScript, PNG only)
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
