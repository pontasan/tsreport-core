---
type: reference
title: "Annotation variants and appearance geometry"
description: "Select a subtype, target a page and provide its rectangle and subtype-specific data."
package_version: "1.0.1"
---

# Annotation variants and appearance geometry

Select a subtype, target a page and provide its rectangle and subtype-specific data. Use the matching coordinate convention for points, quadrilaterals and appearance matrices.

[Usage guide](../../advanced/forms.md) · [Import rules](../lookup.md)

## Type-only exports

### PdfAnnotationSubtype

```text
type PdfAnnotationSubtype = 'Link' | 'Widget' | 'Text' | 'FreeText' | 'Line' | 'Square' | 'Circle' | 'Polygon' | 'PolyLine' | 'Highlight' | 'Underline' | 'Squiggly' | 'StrikeOut' | 'Stamp' | 'Caret' | 'Ink' | 'Popup' | 'Sound' | 'Movie' | 'Screen' | 'PrinterMark' | 'TrapNet' | 'Watermark' | 'FileAttachment' | 'Redact' | 'Projection' | '3D' | 'RichMedia';
```

### PdfAnnotationLineEnding

```text
type PdfAnnotationLineEnding = 'None' | 'Square' | 'Circle' | 'Diamond' | 'OpenArrow' | 'ClosedArrow' | 'Butt' | 'ROpenArrow' | 'RClosedArrow' | 'Slash';
```

### PdfAnnotationTextIcon

```text
type PdfAnnotationTextIcon = 'Comment' | 'Key' | 'Note' | 'Help' | 'NewParagraph' | 'Paragraph' | 'Insert';
```

### PdfAnnotationStampIcon

```text
type PdfAnnotationStampIcon = 'Approved' | 'Experimental' | 'NotApproved' | 'AsIs' | 'Expired' | 'NotForPublicRelease' | 'Confidential' | 'Final' | 'Sold' | 'Departmental' | 'ForComment' | 'TopSecret' | 'Draft' | 'ForPublicRelease';
```

### PdfAnnotationFileAttachmentIcon

```text
type PdfAnnotationFileAttachmentIcon = 'Graph' | 'Paperclip' | 'PushPin' | 'Tag';
```

### PdfSoundEncoding

```text
type PdfSoundEncoding = 'Raw' | 'Signed' | 'muLaw' | 'ALaw';
```

### PdfFixedPrintMatrix

```text
type PdfFixedPrintMatrix = [number, number, number, number, number, number];
```

### PdfFixedPrint

```text
interface PdfFixedPrint {
  matrix?: PdfFixedPrintMatrix;
  horizontalTranslation?: number;
  verticalTranslation?: number;
}
```

### PdfAnnotationPoint

```text
type PdfAnnotationPoint = [number, number];
```

### PdfAnnotationBorderStyle

```text
type PdfAnnotationBorderStyle = 'solid' | 'dashed' | 'beveled' | 'inset' | 'underline';
```

### PdfAnnotationBorderEffect

```text
interface PdfAnnotationBorderEffect {
  style: 'cloudy';
  /** Cloud intensity from 0 through 2 (PDF /BE /I). */
  intensity: number;
}
```

### PdfAnnotationQuadPoints

```text
type PdfAnnotationQuadPoints = [number, number, number, number, number, number, number, number];
```

### PdfCaretAnnotationSymbol

```text
type PdfCaretAnnotationSymbol = 'P' | 'None';
```

### PdfAnnotationBase

```text
interface PdfAnnotationBase {
  /** Zero-based page index containing the annotation. */
  pageIndex: number;
  /** Annotation rectangle in report top-left user coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** /Contents text. */
  contents?: string;
  /** /NM unique annotation name. */
  name?: string;
  /** /M modification date. */
  modifiedDate?: Date;
  /** /C RGB color as #RRGGBB. */
  color?: string;
  /** Border width (pt) for the /BS dictionary and generated appearance. Default 1. */
  borderWidth?: number;
  /** /BS /D dash array (pt); emits a dashed border style. */
  dashArray?: number[];
  /** Border style written to /BS /S and consumed by the generated appearance. */
  borderStyle?: PdfAnnotationBorderStyle;
  /** Border effect written to /BE and consumed by the generated appearance. */
  borderEffect?: PdfAnnotationBorderEffect;
  /** /CA constant opacity (0..1) applied when painting the annotation. */
  opacity?: number;
  /** Raw PDF annotation flags bitset. */
  flags?: number;
  /** Viewer-bound action retained and serialized but never executed. */
  action?: PdfActionDef;
  /** Annotation /Dest; mutually exclusive with action. */
  destination?: PdfDestinationDef;
  /** Annotation trigger actions written to /AA and never executed by core. */
  additionalActions?: Record<string, PdfActionDef>;
  /** PDF 2.0 annotation-level associated files written as indirect file specifications. */
  associatedFiles?: PdfEmbeddedFile[];
  /** Structure element /ID that owns this annotation through an OBJR. */
  structureElementId?: string;
}
```

### PdfPreservedAnnotation

```text
// Lossless annotation dictionary model for standard subtype entries.
interface PdfPreservedAnnotation extends PdfAnnotationBase {
  model: 'preserved';
  subtype: PdfAnnotationSubtype;
  /** Entries not represented by PdfAnnotationBase or annotation relationships. */
  entries: Record<string, PdfRawValueDef>;
  /** /AP appearance dictionary. */
  appearanceDictionary?: Record<string, PdfRawValueDef>;
  /** /AS appearance state. */
  appearanceState?: string;
  /** Global index in PdfBackendOptions.annotations referenced by /Popup. */
  popupIndex?: number;
  /** Parent annotation index for a preserved Popup. */
  parentIndex?: number;
  /** Reply target annotation index written to /IRT. */
  replyToIndex?: number;
}
```

### PdfLinkAnnotation

```text
interface PdfLinkAnnotation extends PdfAnnotationBase {
  subtype: 'Link';
}
```

### PdfTextAnnotation

```text
interface PdfTextAnnotation extends PdfAnnotationBase {
  subtype: 'Text';
  icon?: PdfAnnotationTextIcon;
  open?: boolean;
}
```

### PdfFreeTextAnnotation

```text
interface PdfFreeTextAnnotation extends PdfAnnotationBase {
  subtype: 'FreeText';
  defaultAppearance: string;
  /** Font used by the generated normal appearance. Required for PDF/A output. */
  fontId?: string;
  /** Paragraph direction used by shaping and visual-order layout. */
  direction?: 'ltr' | 'rtl' | 'auto';
  defaultStyle?: string;
  quadding?: 0 | 1 | 2;
}
```

### PdfLineAnnotation

```text
interface PdfLineAnnotation extends PdfAnnotationBase {
  subtype: 'Line';
  start: PdfAnnotationPoint;
  end: PdfAnnotationPoint;
  lineEndings?: [PdfAnnotationLineEnding, PdfAnnotationLineEnding];
  interiorColor?: string;
}
```

### PdfSquareCircleAnnotation

```text
interface PdfSquareCircleAnnotation extends PdfAnnotationBase {
  subtype: 'Square' | 'Circle';
  interiorColor?: string;
}
```

### PdfTextMarkupAnnotationSubtype

```text
type PdfTextMarkupAnnotationSubtype = 'Highlight' | 'Underline' | 'Squiggly' | 'StrikeOut';
```

### PdfTextMarkupAnnotation

```text
interface PdfTextMarkupAnnotation extends PdfAnnotationBase {
  subtype: PdfTextMarkupAnnotationSubtype;
  quadPoints: PdfAnnotationQuadPoints[];
}
```

### PdfHighlightAnnotation

```text
type PdfHighlightAnnotation = PdfTextMarkupAnnotation;
```

### PdfPolygonAnnotation

```text
interface PdfPolygonAnnotation extends PdfAnnotationBase {
  subtype: 'Polygon' | 'PolyLine';
  vertices: PdfAnnotationPoint[];
  lineEndings?: [PdfAnnotationLineEnding, PdfAnnotationLineEnding];
  interiorColor?: string;
}
```

### PdfStampAnnotation

```text
interface PdfStampAnnotation extends PdfAnnotationBase {
  subtype: 'Stamp';
  icon?: PdfAnnotationStampIcon;
  /** Font used to draw the stamp label. Required for PDF/A output. */
  fontId?: string;
}
```

### PdfCaretAnnotation

```text
interface PdfCaretAnnotation extends PdfAnnotationBase {
  subtype: 'Caret';
  symbol?: PdfCaretAnnotationSymbol;
  rectDifferences?: [number, number, number, number];
}
```

### PdfInkAnnotation

```text
interface PdfInkAnnotation extends PdfAnnotationBase {
  subtype: 'Ink';
  paths: PdfAnnotationPoint[][];
}
```

### PdfPopupAnnotation

```text
interface PdfPopupAnnotation extends PdfAnnotationBase {
  subtype: 'Popup';
  /** Index in PdfBackendOptions.annotations of the parent markup annotation. */
  parentIndex: number;
  open?: boolean;
}
```

### PdfPrepressAppearance

```text
interface PdfPrepressAppearance {
  /** Appearance-state name used when AP/N contains alternate appearances. */
  name: string;
  bbox: PdfPageBox;
  content: Uint8Array;
  matrix?: [number, number, number, number, number, number];
  resources?: Record<string, PdfRawValueDef>;
}
```

### PdfPrinterMarkAppearance

```text
interface PdfPrinterMarkAppearance extends PdfPrepressAppearance {
  markStyle?: string;
  colorants?: Record<string, PdfSeparationColorSpaceDef>;
}
```

### PdfPrinterMarkAnnotation

```text
interface PdfPrinterMarkAnnotation extends PdfAnnotationBase {
  subtype: 'PrinterMark';
  /** Printer-mark kind such as ColorBar or RegistrationTarget. */
  markName?: string;
  appearances: PdfPrinterMarkAppearance[];
  /** Required when more than one normal appearance is present. */
  appearanceState?: string;
}
```

### PdfTrapNetAnnotation

```text
interface PdfTrapNetAnnotation extends PdfAnnotationBase {
  subtype: 'TrapNet';
  appearances: PdfPrepressAppearance[];
  /** Required current trap-network appearance state. */
  appearanceState: string;
  /** Date-based invalidation and object-version invalidation are mutually exclusive. */
  lastModified?: Date;
  /** Generates Version and AnnotStates from the serialized page description. */
  version?: 'page-description';
  /** Font resource IDs replaced while producing the trap network. */
  fontFauxingFontIds?: string[];
}
```

### PdfWatermarkAnnotation

```text
interface PdfWatermarkAnnotation extends PdfAnnotationBase {
  subtype: 'Watermark';
  fixedPrint?: PdfFixedPrint;
}
```

### PdfFileAttachmentAnnotation

```text
interface PdfFileAttachmentAnnotation extends PdfAnnotationBase {
  subtype: 'FileAttachment';
  file: PdfEmbeddedFile;
  icon?: PdfAnnotationFileAttachmentIcon;
}
```

### PdfRedactAnnotation

```text
// Redaction annotation (ISO 32000 §12.5.6.23): marks regions for removal.
interface PdfRedactAnnotation extends PdfAnnotationBase {
  subtype: 'Redact';
  /** /QuadPoints content regions to be redacted. */
  quadPoints?: PdfAnnotationQuadPoints[];
  /** /IC interior color filling the region after redaction, as #RRGGBB. */
  interiorColor?: string;
  /** /OverlayText drawn over the redacted region. */
  overlayText?: string;
  /** /DA default appearance content used to paint overlayText. Required with overlayText. */
  defaultAppearance?: string;
  /** /Repeat: repeat the overlay text to fill the region. */
  repeatOverlay?: boolean;
  /** /Q overlay-text quadding: 0 left-justified, 1 centered, 2 right-justified. */
  overlayQuadding?: 0 | 1 | 2;
  /** /RO replacement Form XObject. Takes precedence over IC and text overlay entries when redaction is applied. */
  overlayAppearance?: Extract<PdfRawValueDef, {
      kind: 'stream';
  }>;
}
```

### PdfAnnotation

```text
type PdfAnnotation = PdfPreservedAnnotation | PdfLinkAnnotation | PdfTextAnnotation | PdfFreeTextAnnotation | PdfLineAnnotation | PdfSquareCircleAnnotation | PdfTextMarkupAnnotation | PdfPolygonAnnotation | PdfStampAnnotation | PdfCaretAnnotation | PdfInkAnnotation | PdfPopupAnnotation | PdfSoundAnnotation | PdfMovieAnnotation | PdfScreenAnnotation | PdfPrinterMarkAnnotation | PdfTrapNetAnnotation | PdfWatermarkAnnotation | PdfFileAttachmentAnnotation | PdfRedactAnnotation | PdfProjectionAnnotation | Pdf3DAnnotation | PdfRichMediaAnnotation;
```

## Referenced contracts

* [Pdf3DAnnotation, PdfMovieAnnotation, PdfProjectionAnnotation, PdfRichMediaAnnotation, PdfScreenAnnotation, PdfSoundAnnotation](annotation-media.md)
* [PdfEmbeddedFile](attachments.md)
* [PdfPageBox](pages.md)
* [PdfActionDef, PdfDestinationDef, PdfRawValueDef](../template/actions.md)
* [PdfSeparationColorSpaceDef](../template/colors.md)
