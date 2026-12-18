---
type: reference
title: "Hinting, bitmaps and rasterization"
description: "Use the target pixels per em for hinted metrics and rasterization."
package_version: "1.0.1"
---

# Hinting, bitmaps and rasterization

Use the target pixels per em for hinted metrics and rasterization. Check for null on fonts without the requested data. Keep unhinted coordinates for vector output.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

## Runtime exports

### rasterizeTrueTypeHintingState

```text
// Scan-converts a grid-fitted TrueType point zone using SCANCTRL/SCANTYPE.
function rasterizeTrueTypeHintingState(state: TrueTypeHintingState, ppem: number, transform?: TrueTypeRasterTransform): TrueTypeRasterBitmap;
```

### usesTrueTypeDropoutControl

```text
// Resolves the SCANCTRL enabling and blocking flags defined by OpenType.
function usesTrueTypeDropoutControl(scanControl: number, ppem: number, transform?: TrueTypeRasterTransform): boolean;
```

## Type-only exports

### TrueTypeHintingState

```text
// Grid-fitted contour and phantom points used by the TrueType scan converter.
interface TrueTypeHintingState {
  /** Contour points in F26Dot6 device pixels. */
  readonly x: readonly number[];
  readonly y: readonly number[];
  readonly onCurve: readonly boolean[];
  readonly contourEnds: readonly number[];
  /** Horizontal PP1/PP2 followed by vertical PP3/PP4, in F26Dot6 pixels. */
  readonly phantomX: readonly number[];
  readonly phantomY: readonly number[];
  readonly advance: number;
  readonly scanControl: number;
  readonly scanType: number;
  readonly instructed: boolean;
}
```

### TrueTypeHintingTransform

```text
interface TrueTypeHintingTransform {
  readonly horizontalPpem?: number;
  /** Post-hinting affine matrix in device space. */
  readonly matrix?: {
      readonly xx: number;
      readonly xy: number;
      readonly yx: number;
      readonly yy: number;
  };
  /** Post-hinting device translation in pixels. */
  readonly translateX?: number;
  readonly translateY?: number;
  readonly rotated?: boolean;
  readonly stretched?: boolean;
}
```

### TrueTypeRasterBitmap

```text
// Monochrome bitmap in device-pixel coordinates; rows are stored bottom-up.
interface TrueTypeRasterBitmap {
  readonly xMin: number;
  readonly yMin: number;
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
  readonly dropoutControl: boolean;
  readonly scanType: number;
}
```

### TrueTypeRasterTransform

```text
type TrueTypeRasterTransform = TrueTypeHintingTransform;
```

### EbscTable

```text
interface EbscTable {
  readonly strikes: EbscStrike[];
  /** Returns the substitute strike ppem for the given ppem @returns [substitutePpemX, substitutePpemY] or null */
  getSubstitutePpem(ppemX: number, ppemY: number): {
      substitutePpemX: number;
      substitutePpemY: number;
  } | null;
}
```

### EbscStrike

```text
interface EbscStrike {
  hori: SbitLineMetrics;
  vert: SbitLineMetrics;
  ppemX: number;
  ppemY: number;
  substitutePpemX: number;
  substitutePpemY: number;
}
```

### CffHintParams

```text
// CFF hinting parameters extracted from the Private DICT
interface CffHintParams {
  /** Array of blue zone pairs (bottom, top) — positive alignment zones */
  blueValues: number[];
  /** Array of other blues pairs (bottom, top) — negative alignment zones */
  otherBlues: number[];
  /** Family blues (family version of blueValues) */
  familyBlues: number[];
  /** Family other blues (family version of otherBlues) */
  familyOtherBlues: number[];
  /** Scale factor for blue zone snapping (default: 0.039625) */
  blueScale: number;
  /** Blue zone shift value (default: 7) */
  blueShift: number;
  /** Blue zone fuzz value (default: 1) */
  blueFuzz: number;
  /** Standard horizontal stem width */
  stdHW: number;
  /** Standard vertical stem width */
  stdVW: number;
  /** List of horizontal stem snap values */
  stemSnapH: number[];
  /** List of vertical stem snap values */
  stemSnapV: number[];
  /** Force bold flag */
  forceBold: boolean;
  /** Language group (0 or 1) */
  languageGroup: number;
}
```

## Referenced definitions (no direct import)

### BitmapGlyphData

```text
// Bitmap glyph data
interface BitmapGlyphData {
  /** Bitmap data (PNG for CBDT, raw bitmap for EBDT) */
  readonly data: Uint8Array;
  /** Image format number */
  readonly format: number;
  /** Metrics */
  readonly metrics: BitmapMetrics;
}
```

### SbitLineMetrics

```text
// EBSC table: Embedded Bitmap Scaling Scaling map from requested ppem to an available strike ppem
interface SbitLineMetrics {
  ascender: number;
  descender: number;
  widthMax: number;
  caretSlopeNumerator: number;
  caretSlopeDenominator: number;
  caretOffset: number;
  minOriginSB: number;
  minAdvanceSB: number;
  maxBeforeBL: number;
  minAfterBL: number;
  pad1: number;
  pad2: number;
}
```

### BitmapMetrics

```text
// Bitmap metrics
interface BitmapMetrics {
  readonly height: number;
  readonly width: number;
  readonly horiBearingX: number;
  readonly horiBearingY: number;
  readonly horiAdvance: number;
  readonly vertBearingX: number;
  readonly vertBearingY: number;
  readonly vertAdvance: number;
}
```
