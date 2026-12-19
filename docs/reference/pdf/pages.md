---
type: reference
title: "Page options, labels, separations and conformance"
description: "Use final page indices."
package_version: "1.0.3"
---

# Page options, labels, separations and conformance

Use final page indices. Keep the paper boxes and orientation consistent with the render page. Provide the target ICC profile for print conversion.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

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
  /** Zero-based page index where this label range starts. */
  pageIndex: number;
  /** PDF page label style: decimal, uppercase/lowercase roman, uppercase/lowercase letters. */
  style?: PdfPageLabelStyle;
  /** Prefix prepended to generated page numbers. */
  prefix?: string;
  /** First number in this label range. */
  start?: number;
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
  /** Zero-based indexes of every page representing the same document page. */
  pages: number[];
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
  /** Page dictionary /CropBox in default user-space units. */
  cropBox?: PdfPageBox;
  /** Page dictionary /BleedBox in default user-space units. */
  bleedBox?: PdfPageBox;
  /** Page dictionary /TrimBox in default user-space units. */
  trimBox?: PdfPageBox;
  /** Page dictionary /ArtBox in default user-space units. */
  artBox?: PdfPageBox;
  /** Page dictionary /Rotate value. */
  rotate?: PdfPageRotation;
  /** Page dictionary /UserUnit value. */
  userUnit?: number;
  /** Annotation tab order. */
  tabs?: 'R' | 'C' | 'S';
  /** Presentation page duration in seconds. */
  duration?: number;
  /** Presentation transition dictionary. */
  transition?: PdfPageTransitionDef;
  /** Typed measurement viewports or raw viewport dictionaries retained verbatim. */
  viewports?: (PdfMeasurementViewport | Record<string, PdfRawValueDef>)[];
  /** Page additional-actions dictionary. Actions are retained, not executed. */
  additionalActions?: Record<string, PdfRawValueDef>;
  /** Typed page trigger actions. Actions are retained, not executed. */
  additionalActionModels?: Record<string, PdfActionDef>;
  /** Page metadata stream. */
  metadata?: Extract<PdfRawValueDef, {
      kind: 'stream';
  }>;
  /** Page-piece dictionary. */
  pieceInfo?: Record<string, PdfRawValueDef>;
  /** Page modification date; required when pieceInfo is present. */
  lastModified?: PdfRawValueDef;
  /** Image resource ID emitted as the page dictionary /Thumb image XObject. */
  thumbnailImageId?: string;
  /** Separation-page relationship. Declaring it on one member applies it to the complete page set. */
  separationInfo?: PdfSeparationInfo;
  /** Page-level transparency group dictionary. */
  transparencyGroup?: PdfPageTransparencyGroup;
}
```

### PdfOutputIntentProfile

```text
// ICC profile embedded by a PDF OutputIntent dictionary.
interface PdfOutputIntentProfile {
  /** Number of color components declared by the ICC profile stream. */
  components: 1 | 3 | 4;
  /** Complete ICC profile bytes. */
  data: Uint8Array;
}
```

### PdfOutputIntent

```text
// Catalog OutputIntent dictionary (ISO 32000-2, 14.11.5).
interface PdfOutputIntent {
  /** Output-intent subtype name written as /S. */
  subtype: string;
  outputCondition?: string;
  outputConditionIdentifier?: string;
  registryName?: string;
  info?: string;
  /** Embedded destination ICC profile. */
  destinationProfile?: PdfOutputIntentProfile;
  /** Externally referenced destination profile dictionary. */
  destinationProfileReference?: Record<string, PdfRawValueDef>;
}
```

## Referenced definitions (no direct import)

### PdfXConformance

```text
// PDF/X print conformance (PDF/X-1a:2003 = CMYK/spot only, PDF 1.4, no transparency)
type PdfXConformance = 'PDF/X-1a';
```

### PdfXOutputProfile

```text
// CMYK destination profile and output-condition metadata for PDF/X-1a.
interface PdfXOutputProfile {
  /** Complete ICC output-profile bytes. The data color space must be CMYK. */
  data: Uint8Array;
  /** Registered or locally unique output-condition identifier. */
  outputConditionIdentifier: string;
  outputCondition?: string;
  registryName?: string;
  info?: string;
  /** ICC rendering intent used for every RGB-to-CMYK conversion. */
  renderingIntent?: IccRenderingIntent;
}
```

## Referenced contracts

* [PdfMeasurementViewport](measurement.md)
* [IccRenderingIntent](../render/color.md)
* [PdfActionDef, PdfRawValueDef](../template/actions.md)
* [PdfDeviceNColorSpaceDef, PdfSeparationColorSpaceDef](../template/colors.md)
* [PdfPageTransitionDef](../template/graphics.md)
* [PageTransparencyGroupDef](../template/structure.md)
