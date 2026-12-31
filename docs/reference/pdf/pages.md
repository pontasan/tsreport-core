---
type: reference
title: "Page options, labels, separations and conformance"
description: "PdfPageOptions, page boxes, PdfPageLabel, output intents and PDF profiles."
package_version: "1.4.0"
---

# Page options, labels, separations and conformance

Index pageOptions by final zero-based page position. Boxes use PDF default user space. Imported page boxes use top-left coordinates. Supply the intended ICC profile for print conversion.

[`tsreport-core`](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

For PDF/X-1a use exactly one finished box (`trimBox` or `artBox`) in the output. Avoid transparency, links, interactive forms and encryption. A supplied output profile must be ICC v2 CMYK output class (`prtr`). Both PDF/X and PDF/A manage `outputIntents` internally and disallow encryption. PDF/A-1 also prohibits transparency. See [PDF export](../../output/pdf.md).

## Type-only exports

### PdfAConformance

```text
// PDF/A conformance level
type PdfAConformance = 'PDF/A-1b' | 'PDF/A-2b' | 'PDF/A-3b';
```

### PdfPageBoundary

```text
type PdfPageBoundary = 'MediaBox' | 'CropBox' | 'BleedBox' | 'TrimBox' | 'ArtBox';
```

### PdfPageLabelStyle

```text
type PdfPageLabelStyle = 'D' | 'R' | 'r' | 'A' | 'a';
```

### PdfPageLabel

```text
interface PdfPageLabel {
  pageIndex: number; // Zero-based page index where this label range starts.
  style?: PdfPageLabelStyle; // PDF page label style: decimal, uppercase/lowercase roman, uppercase/lowercase letters.
  prefix?: string; // Prefix prepended to generated page numbers.
  start?: number; // First number in this label range.
}
```

### PdfPageRotation

```text
type PdfPageRotation = 0 | 90 | 180 | 270;
```

### PdfPageBox

```text
type PdfPageBox = [number, number, number, number];
```

### PdfDeviceColorant

```text
type PdfDeviceColorant = {
  kind: 'name';
  value: string;
} | {
  kind: 'string';
  value: string;
};
```

### PdfSeparationInfo

```text
// Page-set relationship for composite/separation production pages.
interface PdfSeparationInfo {
  pages: number[]; // Zero-based indexes of every page representing the same document page.
  deviceColorant: PdfDeviceColorant;
  colorSpace?: PdfSeparationColorSpaceDef | PdfDeviceNColorSpaceDef;
}
```

### PdfPageTransparencyGroup

```text
type PdfPageTransparencyGroup = PageTransparencyGroupDef;
```

### PdfPageOptions

```text
interface PdfPageOptions {
  cropBox?: PdfPageBox; // Page dictionary /CropBox in default user-space units.
  bleedBox?: PdfPageBox; // Page dictionary /BleedBox in default user-space units.
  trimBox?: PdfPageBox; // Page dictionary /TrimBox in default user-space units.
  artBox?: PdfPageBox; // Page dictionary /ArtBox in default user-space units.
  rotate?: PdfPageRotation; // Page dictionary /Rotate value.
  userUnit?: number; // Page dictionary /UserUnit value.
  tabs?: 'R' | 'C' | 'S'; // Annotation tab order.
  duration?: number; // Presentation page duration in seconds.
  transition?: PdfPageTransitionDef; // Presentation transition dictionary.
  viewports?: (PdfMeasurementViewport | Record<string, PdfRawValueDef>)[]; // Typed measurement viewports or raw viewport dictionaries retained verbatim.
  additionalActions?: Record<string, PdfRawValueDef>; // Page additional-actions dictionary. Actions are retained, not executed.
  additionalActionModels?: Record<string, PdfActionDef>; // Typed page trigger actions. Actions are retained, not executed.
  /** Page metadata stream. */
  metadata?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  pieceInfo?: Record<string, PdfRawValueDef>; // Page-piece dictionary.
  lastModified?: PdfRawValueDef; // Page modification date; required when pieceInfo is present.
  thumbnailImageId?: string; // Image resource ID emitted as the page dictionary /Thumb image XObject.
  separationInfo?: PdfSeparationInfo; // Separation-page relationship. Declaring it on one member applies it to the complete page set.
  transparencyGroup?: PdfPageTransparencyGroup; // Page-level transparency group dictionary.
}
```

### PdfOutputIntentProfile

```text
// ICC profile embedded by a PDF OutputIntent dictionary.
interface PdfOutputIntentProfile {
  components: 1 | 3 | 4; // Number of color components declared by the ICC profile stream.
  data: Uint8Array; // Complete ICC profile bytes.
}
```

### PdfOutputIntent

```text
// Catalog OutputIntent dictionary (ISO 32000-2, 14.11.5).
interface PdfOutputIntent {
  subtype: string; // Output-intent subtype name written as /S.
  outputCondition?: string;
  outputConditionIdentifier?: string;
  registryName?: string;
  info?: string;
  destinationProfile?: PdfOutputIntentProfile; // Embedded destination ICC profile.
  destinationProfileReference?: Record<string, PdfRawValueDef>; // Externally referenced destination profile dictionary.
}
```

## Referenced definitions (no direct import)

### PdfXConformance (local to PdfBackendOptions)

```text
// PDF/X print conformance (PDF/X-1a:2003 = CMYK/spot only, PDF 1.4, no transparency)
type PdfXConformance = 'PDF/X-1a';
```

### PdfXOutputProfile (local to PdfBackendOptions)

```text
// CMYK destination profile and output-condition metadata for PDF/X-1a.
interface PdfXOutputProfile {
  data: Uint8Array; // Complete ICC output-profile bytes. The data color space must be CMYK.
  outputConditionIdentifier: string; // Registered or locally unique output-condition identifier.
  outputCondition?: string;
  registryName?: string;
  info?: string;
  renderingIntent?: IccRenderingIntent; // ICC rendering intent used for every RGB-to-CMYK conversion.
}
```

## Referenced contracts

* [PdfMeasurementViewport](measurement.md)
* [IccRenderingIntent](../render/color.md)
* [PdfActionDef, PdfRawValueDef](../template/actions.md)
* [PdfDeviceNColorSpaceDef, PdfSeparationColorSpaceDef](../template/colors.md)
* [PdfPageTransitionDef](../template/graphics.md)
* [PageTransparencyGroupDef](../template/structure.md)
