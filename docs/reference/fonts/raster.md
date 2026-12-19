---
type: reference
title: "Hinting, bitmaps and rasterization"
description: "TrueTypeHintingState, scan conversion and bitmap metrics."
package_version: "1.0.4"
---

# Hinting, bitmaps and rasterization

Use font.rasterizeTrueTypeGlyph(glyphId, ppem) for a face or rasterizeTrueTypeHintingState for an existing state. Check nullable results. Keep unhinted coordinates for vector output.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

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
  readonly x: readonly number[]; // Contour points in F26Dot6 device pixels.
  readonly y: readonly number[];
  readonly onCurve: readonly boolean[];
  readonly contourEnds: readonly number[];
  readonly phantomX: readonly number[]; // Horizontal PP1/PP2 followed by vertical PP3/PP4, in F26Dot6 pixels.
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
  readonly translateX?: number; // Post-hinting device translation in pixels.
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
  blueValues: number[]; // Array of blue zone pairs (bottom, top) — positive alignment zones
  otherBlues: number[]; // Array of other blues pairs (bottom, top) — negative alignment zones
  familyBlues: number[]; // Family blues (family version of blueValues)
  familyOtherBlues: number[]; // Family other blues (family version of otherBlues)
  blueScale: number; // Scale factor for blue zone snapping (default: 0.039625)
  blueShift: number; // Blue zone shift value (default: 7)
  blueFuzz: number; // Blue zone fuzz value (default: 1)
  stdHW: number; // Standard horizontal stem width
  stdVW: number; // Standard vertical stem width
  stemSnapH: number[]; // List of horizontal stem snap values
  stemSnapV: number[]; // List of vertical stem snap values
  forceBold: boolean; // Force bold flag
  languageGroup: number; // Language group (0 or 1)
}
```

## Referenced definitions (no direct import)

### BitmapGlyphData (local to Font)

```text
// Bitmap glyph data
interface BitmapGlyphData {
  readonly data: Uint8Array; // Bitmap data (PNG for CBDT, raw bitmap for EBDT)
  readonly format: number; // Image format number
  readonly metrics: BitmapMetrics; // Metrics
}
```

### SbitLineMetrics (local to EbscStrike)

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

### BitmapMetrics (local to BitmapGlyphData)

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
