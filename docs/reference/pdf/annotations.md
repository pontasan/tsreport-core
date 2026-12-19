---
type: reference
title: "Annotation variants and appearance geometry"
description: "PdfAnnotation union, subtype, pageIndex, rectangles and appearance data."
package_version: "1.0.4"
---

# Annotation variants and appearance geometry

Choose a subtype before supplying its fields. Use a zero-based pageIndex and top-left report coordinates for the rectangle. Check each subtype for point, quad and appearance conventions.

[`tsreport-core`](../lookup.md) · [Inspect forms, add annotations and apply redactions](../../advanced/forms.md)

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
  intensity: number; // Cloud intensity from 0 through 2 (PDF /BE /I).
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
  pageIndex: number; // Zero-based page index containing the annotation.
  x: number; // Annotation rectangle in report top-left user coordinates.
  y: number;
  width: number;
  height: number;
  contents?: string; // /Contents text.
  name?: string; // /NM unique annotation name.
  modifiedDate?: Date; // /M modification date.
  color?: string; // /C RGB color as #RRGGBB.
  borderWidth?: number; // Border width (pt) for the /BS dictionary and generated appearance. Default 1.
  dashArray?: number[]; // /BS /D dash array (pt); emits a dashed border style.
  borderStyle?: PdfAnnotationBorderStyle; // Border style written to /BS /S and consumed by the generated appearance.
  borderEffect?: PdfAnnotationBorderEffect; // Border effect written to /BE and consumed by the generated appearance.
  opacity?: number; // /CA constant opacity (0..1) applied when painting the annotation.
  flags?: number; // Raw PDF annotation flags bitset.
  action?: PdfActionDef; // Viewer-bound action retained and serialized but never executed.
  destination?: PdfDestinationDef; // Annotation /Dest; mutually exclusive with action.
  additionalActions?: Record<string, PdfActionDef>; // Annotation trigger actions written to /AA and never executed by core.
  associatedFiles?: PdfEmbeddedFile[]; // PDF 2.0 annotation-level associated files written as indirect file specifications.
  structureElementId?: string; // Structure element /ID that owns this annotation through an OBJR.
}
```

### PdfPreservedAnnotation

```text
// Lossless annotation dictionary model for standard subtype entries.
interface PdfPreservedAnnotation extends PdfAnnotationBase {
  model: 'preserved';
  subtype: PdfAnnotationSubtype;
  entries: Record<string, PdfRawValueDef>; // Entries not represented by PdfAnnotationBase or annotation relationships.
  appearanceDictionary?: Record<string, PdfRawValueDef>; // /AP appearance dictionary.
  appearanceState?: string; // /AS appearance state.
  popupIndex?: number; // Global index in PdfBackendOptions.annotations referenced by /Popup.
  parentIndex?: number; // Parent annotation index for a preserved Popup.
  replyToIndex?: number; // Reply target annotation index written to /IRT.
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
  fontId?: string; // Font used by the generated normal appearance. Required for PDF/A output.
  direction?: 'ltr' | 'rtl' | 'auto'; // Paragraph direction used by shaping and visual-order layout.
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
  fontId?: string; // Font used to draw the stamp label. Required for PDF/A output.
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
  parentIndex: number; // Index in PdfBackendOptions.annotations of the parent markup annotation.
  open?: boolean;
}
```

### PdfPrepressAppearance

```text
interface PdfPrepressAppearance {
  name: string; // Appearance-state name used when AP/N contains alternate appearances.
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
  markName?: string; // Printer-mark kind such as ColorBar or RegistrationTarget.
  appearances: PdfPrinterMarkAppearance[];
  appearanceState?: string; // Required when more than one normal appearance is present.
}
```

### PdfTrapNetAnnotation

```text
interface PdfTrapNetAnnotation extends PdfAnnotationBase {
  subtype: 'TrapNet';
  appearances: PdfPrepressAppearance[];
  appearanceState: string; // Required current trap-network appearance state.
  lastModified?: Date; // Date-based invalidation and object-version invalidation are mutually exclusive.
  version?: 'page-description'; // Generates Version and AnnotStates from the serialized page description.
  fontFauxingFontIds?: string[]; // Font resource IDs replaced while producing the trap network.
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
  quadPoints?: PdfAnnotationQuadPoints[]; // /QuadPoints content regions to be redacted.
  interiorColor?: string; // /IC interior color filling the region after redaction, as #RRGGBB.
  overlayText?: string; // /OverlayText drawn over the redacted region.
  defaultAppearance?: string; // /DA default appearance content used to paint overlayText. Required with overlayText.
  repeatOverlay?: boolean; // /Repeat: repeat the overlay text to fill the region.
  overlayQuadding?: 0 | 1 | 2; // /Q overlay-text quadding: 0 left-justified, 1 centered, 2 right-justified.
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
