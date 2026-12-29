---
type: reference
title: "ICC conversion and overprint"
description: "parseTemplateColor, ICC transforms, overprint plates and transparency analysis."
package_version: "1.1.0"
---

# ICC conversion and overprint

Keep the original color string for print. Inspect the ICC profile before creating the transform. Use matching colorant order when updating plates. Analyze transparency on the source PDF.

[`tsreport-core`](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

## Runtime exports

### analyzePdfPageTransparency

```text
// Applies ISO 32000-2 Annex Q to one page in a PDF byte sequence. Only resources reached by rendered content are inspected.
function analyzePdfPageTransparency(pdf: Uint8Array, pageIndex: number, options?: PdfTransparencyAnalysisOptions): PdfPageTransparencyAnalysis;
```

### analyzeParsedPdfPageTransparency

```text
// Applies ISO 32000-2 Annex Q to one page of an already parsed document.
function analyzeParsedPdfPageTransparency(doc: PdfDocument, pageIndex: number): PdfPageTransparencyAnalysis;
```

### inspectIccProfile

```text
// Validates and exposes the normative ICC profile header and tag directory.
function inspectIccProfile(data: Uint8Array): IccProfileHeader;
```

### parseIccProfile

```text
function parseIccProfile(data: Uint8Array): IccTransform | null;
```

### parseTemplateColor

Accepts RGB and RGBA hexadecimal strings with 3, 4, 6 or 8 digits, optionally prefixed by #. Print colors use cmyk(C,M,Y,K), spot(Name,C,M,Y,K) or devicen(Names;Tints;C,M,Y,K) with percentages from 0 through 100. DeviceN requires one tint per nonempty name. Calibrated colors use calgray, calrgb or lab with a positive white point and positive gamma where applicable. Numeric arguments must be complete finite decimal values. Invalid colors throw an error containing the input. Disable paint in the template with null, not a color string.

PDF, Canvas, SVG and DXF use the template color grammar. The strings `none` and `transparent` are invalid colors. Use `null` for a disabled shape fill, stroke or table cell background. For an element's background, omit the color and use `mode: 'transparent'`. DXF uses the RGB approximation for true color and the nearest indexed color for ACI.

```text
function parseTemplateColor(color: string): TemplateColor;
```

### toDisplayColor

```text
// Converts a print color to its #RRGGBB approximation for CSS/SVG contexts; every other string passes through unchanged.
function toDisplayColor(color: string): string;
```

### isPrintColor

```text
// True when the string uses a native PDF color form beyond device RGB.
function isPrintColor(color: string): boolean;
```

### createPdfPrintColorTransform

```text
// Creates the process-color preview transform from the same ICC profile used for print output.
function createPdfPrintColorTransform(profile: Uint8Array, intent?: IccRenderingIntent): PdfPrintColorTransform;
```

### resolvePdfPrintColor

```text
// Resolves template and imported PDF solid paints without discarding plates.
function resolvePdfPrintColor(paint: string | PdfSpecialColorDef, transform?: PdfPrintColorTransform): PdfPrintColor;
```

### compositePdfPrintPlates

```text
// Applies one source color to an interleaved native plate raster. Unspecified plates are knocked out when overprint is disabled and preserved when it is enabled. OPM 1 suppresses zero DeviceCMYK process components.
function compositePdfPrintPlates(plates: Float64Array, colorants: string[], color: PdfPrintColor, alpha: number, overprint: boolean, mode: OverprintMode): void;
```

### compositePdfOverprintRgba

```text
// Composites an overprint object into an RGBA preview using native plate rules.
function compositePdfOverprintRgba(target: Uint8ClampedArray, source: Uint8ClampedArray, paints: readonly PdfOverprintPaint[], fillOverprint: boolean, strokeOverprint: boolean, mode: OverprintMode, blendMode: BlendMode, transform?: PdfPrintColorTransform, tables?: Map<string, Uint32Array>): void;
```

## Type-only exports

### PdfTransparencyReason

```text
type PdfTransparencyReason = 'soft-mask' | 'non-unit-fill-alpha' | 'non-unit-stroke-alpha' | 'non-normal-blend-mode' | 'transparency-group' | 'image-soft-mask' | 'image-smask-in-data' | 'annotation-blend-mode';
```

### PdfTransparencyFinding

```text
interface PdfTransparencyFinding {
  reason: PdfTransparencyReason;
  location: string;
}
```

### PdfPageTransparencyAnalysis

```text
interface PdfPageTransparencyAnalysis {
  transparent: boolean;
  findings: PdfTransparencyFinding[];
}
```

### PdfTransparencyAnalysisOptions

```text
interface PdfTransparencyAnalysisOptions {
  password?: string;
}
```

### IccProfileHeader

```text
interface IccProfileHeader {
  size: number;
  versionMajor: number;
  versionMinor: number;
  profileClass: IccProfileClass;
  dataColorSpace: string;
  connectionSpace: string;
  components: number | null;
  renderingIntent: IccRenderingIntent;
  illuminant: readonly [number, number, number];
}
```

### IccProfileClass

```text
type IccProfileClass = 'input' | 'display' | 'output' | 'deviceLink' | 'colorSpace' | 'abstract' | 'namedColor';
```

### IccRenderingIntent

```text
type IccRenderingIntent = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';
```

### IccTransform

```text
interface IccTransform {
  components: number; // Number of device components the transform consumes
  sourceColorSpace: string; // ICC data color-space signature without its padding byte.
  toXyz(components: number[], intent?: IccRenderingIntent): [number, number, number]; // Transforms device components (0..1 each) to PCSXYZ (D50).
  toRgb(components: number[], intent?: IccRenderingIntent, blackPointCompensation?: boolean): [number, number, number]; // Transforms device components (0..1 each) to sRGB (0..1 each).
}
```

### CalibratedColor

```text
type CalibratedColor = {
  kind: 'calgray';
  gray: number;
  whitePoint: [number, number, number];
  gamma: number;
} | {
  kind: 'calrgb';
  components: [number, number, number];
  whitePoint: [number, number, number];
  gamma: [number, number, number];
  matrix: [number, number, number, number, number, number, number, number, number];
} | {
  kind: 'lab';
  components: [number, number, number];
  whitePoint: [number, number, number];
  range: [number, number, number, number];
};
```

### DeviceNColor

```text
interface DeviceNColor {
  names: string[];
  tints: number[];
  alternateCmyk: [number, number, number, number];
}
```

### TemplateColor

```text
interface TemplateColor {
  r: number; // sRGB approximation, 0..1
  g: number;
  b: number;
  cmyk: [number, number, number, number] | null; // Native CMYK components 0..1 (null for RGB colors)
  spotName: string | null; // Spot color name (null for process colors)
  deviceN: DeviceNColor | null; // DeviceN process/spot colorants (null for non-DeviceN colors)
  calibrated: CalibratedColor | null; // Native calibrated PDF color space (null for RGB/CMYK/spot colors)
  alpha: number; // Alpha 0..1 (from #RRGGBBAA; print colors are opaque)
}
```

### PdfPrintColor

```text
// Native colorants plus the process-color preview of one PDF paint value.
interface PdfPrintColor {
  kind: PdfPrintColorKind;
  colorants: string[];
  components: number[];
  processCmyk: [number, number, number, number];
  displayRgb: [number, number, number];
}
```

### PdfPrintColorKind

```text
type PdfPrintColorKind = 'gray' | 'rgb' | 'cmyk' | 'separation' | 'deviceN';
```

### PdfOverprintPaint

```text
// One solid paint observed while an overprint object is rasterized.
interface PdfOverprintPaint {
  color: PdfPrintColor;
  stroke: boolean;
}
```

### PdfPrintColorTransform

```text
// Bidirectional process-color transform owned by one CMYK output profile.
interface PdfPrintColorTransform {
  rgbToProcess(rgb: readonly [number, number, number]): [number, number, number, number];
  processToRgb(cmyk: readonly [number, number, number, number]): [number, number, number];
}
```

## Referenced contracts

* [PdfDocument](../pdf/objects.md)
* [BlendMode, OverprintMode](tree.md)
* [PdfSpecialColorDef](../template/colors.md)
