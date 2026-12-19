---
type: reference
title: "Metrics, glyphs, shaping and measurement"
description: "Font metrics and glyph advances use font units."
package_version: "1.0.3"
---

# Metrics, glyphs, shaping and measurement

Font metrics and glyph advances use font units. Use TextMeasurer for point sizes. Track source clusters when one glyph represents several characters. Public FontLoadOptions inherits its fields through ParseFontOptions.

[Usage guide](../../fonts/measurement.md) · [Import rules](../lookup.md)

## Runtime exports

### TextMeasurer

```text
// Text measurement Computes text width based on font metrics Supports GSUB/GPOS shaping
class TextMeasurer {
  readonly font: Font;
  constructor(font: Font);
  /** Measure the width of text Applies GSUB (ligatures, etc.) and GPOS (kerning, etc.) */
  measure(text: string, fontSize: number, options?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment'>): TextMeasurement;
  /** Measure text and return the shaping result together with per-code-point advances. Performs exactly one shaping pass; the caller reuses the shaped glyphs for rendering. */
  measureShaped(text: string, fontSize: number, vertical: boolean, trackingAdjustment?: number, ppem?: number, options?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment' | 'ppem'>): ShapedMeasurement;
  /** Measure the width of text (simplified version, no GSUB/GPOS) Kept for backward compatibility */
  measureSimple(text: string, fontSize: number): TextMeasurement;
  /** Compute the line height */
  getLineHeight(fontSize: number): number;
  /** Get the ascender height */
  getAscent(fontSize: number): number;
  /** Get the descender depth (usually negative) */
  getDescent(fontSize: number): number;
  /** Measure the vertical advances of vertical text Applies vertical shaping (vert/vrt2) so metrics match the glyphs actually drawn */
  measureVertical(text: string, fontSize: number): {
      advances: Float64Array;
      totalHeight: number;
  };
}
```

### PathCommand

```text
// Path command type All formats are normalized to cubic Bezier curves
enum PathCommand {
  MoveTo = 0,// x, y
  LineTo = 1,// x, y
  CubicTo = 2,// cp1x, cp1y, cp2x, cp2y, x, y
  Close = 3
}
```

## Type-only exports

### FontLoadOptions

```text
// Font loading options
interface FontLoadOptions extends ParseFontOptions {
}
```

### ShapedGlyph

```text
// A single glyph in a shaping result
interface ShapedGlyph {
  glyphId: number;
  /** Zero-based input code-point index of the source cluster. */
  cluster: number;
  xOffset: number;
  yOffset: number;
  xAdvance: number;
  yAdvance: number;
  /** For ligatures, the number of original code points this glyph replaced (default: 1) */
  componentCount: number;
  /** UAX #50 sideways presentation required after vertical substitutions. */
  verticalRotation?: 0 | 90;
  /** Graphite slot/association data when the font uses Graphite shaping. */
  graphite?: GraphiteGlyphMetadata;
}
```

### ShapeOptions

```text
// Shaping options
interface ShapeOptions {
  script?: string;
  /** OpenType language system or BCP 47 tag; BCP 47 selects AAT `ltag` feature type 39. */
  language?: string;
  features?: Set<string>;
  /** Per-source-cluster OpenType feature values; later entries override earlier entries of the same tag. */
  featureSettings?: readonly OpenTypeFeatureSetting[];
  /** AAT feature/setting pairs advertised by the font's `feat` table. */
  aatFeatures?: readonly MorxFeatureSelector[];
  graphiteFeatures?: ReadonlyMap<number, number>;
  graphiteJustification?: GraphiteJustificationOptions;
  direction?: 'horizontal' | 'vertical';
  /** Selects AAT StartOfText/EndOfText or StartOfLine/EndOfLine state events. */
  aatBoundary?: 'text' | 'line';
  /** Per-glyph tracking adjustment in font units, used by legacy kern minimum subtables. */
  trackingAdjustment?: number;
  /** One standalone JSTF priority suggestion applied while shaping. */
  jstf?: {
      readonly priority: JstfPriority;
      readonly mode: 'shrink' | 'extend';
  };
  /** Device pixels per em for OpenType Device-adjusted shaping metrics. */
  ppem?: number;
}
```

### BitmapGlyphRenderData

```text
// Bitmap glyph data normalized for rendering. All pixel metrics are relative to the glyph origin on the baseline, with the y axis pointing up (font coordinate convention).
interface BitmapGlyphRenderData {
  /** Image payload kind ('mask' and 'bgra' are raw embedded bitmap data). */
  image: 'png' | 'jpeg' | 'tiff' | 'mask' | 'bgra';
  /** Image bytes (PNG/JPEG/TIFF) or raw bitmap rows (mask) */
  data: Uint8Array;
  /** Strike ppem the bitmap was selected from (pixels per em) */
  ppem: number;
  /** Horizontal strike pixels per em. */
  ppemX: number;
  /** Vertical strike pixels per em. */
  ppemY: number;
  /** Device pixel density of the selected sbix strike. */
  ppi?: number;
  /** Bitmap width in pixels (0 = derive from the image data; sbix carries no metrics) */
  width: number;
  /** Bitmap height in pixels (0 = derive from the image data) */
  height: number;
  /** Horizontal offset from the origin to the bitmap's left edge (px) */
  bearingX: number;
  /** Vertical offset from the baseline to the bitmap's bottom edge (px, y-up) */
  bottom: number;
  /** mask only: bits per pixel (1/2/4/8) */
  bitDepth?: number;
  /** mask only: rows are bit-aligned (formats 2/5/7) instead of byte-aligned */
  bitAligned?: boolean;
  /** Draw the scalable outline over the bitmap, as requested by sbix flags bit 1. */
  drawOutlines?: boolean;
}
```

### AatFeatureDescription

```text
// Public, resolved metadata for one AAT feature type.
interface AatFeatureDescription {
  featureType: number;
  nameId: number;
  name: string | null;
  exclusive: boolean;
  /** Selector equivalent to applying no setting, for exclusive features. */
  defaultSelector: number | null;
  settings: readonly AatFeatureSettingDescription[];
}
```

### AatFeatureSettingDescription

```text
interface AatFeatureSettingDescription {
  selector: number;
  nameId: number;
  name: string | null;
  /** BCP 47 tag for feature type 39 selectors; null for selector 0 and other feature types. */
  languageTag: string | null;
}
```

### AatGlyphProperties

```text
interface AatGlyphProperties {
  raw: number;
  floater: boolean;
  hangsLeftOrTop: boolean;
  hangsRightOrBottom: boolean;
  usesComplementaryBracket: boolean;
  complementaryGlyphId: number | null;
  attachesOnRight: boolean;
  directionalityClass: number;
}
```

### FontDeviceMetrics

```text
interface FontDeviceMetrics {
  /** Horizontal and vertical pixels per em used for this device decision. */
  readonly xPpem: number;
  readonly yPpem: number;
  /** Integer horizontal advance selected for raster layout. */
  readonly advanceWidthPixels: number;
  readonly advanceSource: 'linear' | 'hdmx' | 'interpreter';
  /** Whether LTSH/head semantics permit linear advance scaling at this size. */
  readonly linearAdvance: boolean;
  /** Font-wide raster clipping bounds in pixels. */
  readonly verticalBounds: {
      readonly yMax: number;
      readonly yMin: number;
  };
  readonly verticalBoundsSource: 'scaled' | 'VDMX';
  /** Raw gasp flags, or null when the font leaves the rasterizer policy unspecified. */
  readonly gaspBehavior: number | null;
  readonly gridFit: boolean;
  readonly grayscale: boolean;
  readonly symmetricGridFit: boolean;
  readonly symmetricSmoothing: boolean;
}
```

### ColorPaletteColor

```text
interface ColorPaletteColor {
  r: number;
  g: number;
  b: number;
  a: number;
}
```

### ColorPaletteInfo

```text
interface ColorPaletteInfo {
  index: number;
  usableWithLightBackground: boolean;
  usableWithDarkBackground: boolean;
  label: string | null;
  entryLabels: readonly (string | null)[];
}
```

### Glyph

```text
// Glyph data
interface Glyph {
  /** Glyph ID */
  readonly glyphId: number;
  /** Outline data (composite glyphs resolved) */
  readonly outline: GlyphOutline;
  /** Horizontal advance width (font units) */
  readonly advanceWidth: number;
  /** Left side bearing (font units) */
  readonly lsb: number;
  /** Bounding box: xMin */
  readonly xMin: number;
  /** Bounding box: yMin */
  readonly yMin: number;
  /** Bounding box: xMax */
  readonly xMax: number;
  /** Bounding box: yMax */
  readonly yMax: number;
}
```

### GlyphOutline

```text
// Glyph outline data Stored in typed arrays to save memory
interface GlyphOutline {
  /** Path command sequence */
  readonly commands: Uint8Array;
  /** Coordinate values (stored in order, corresponding to commands) */
  readonly coords: Float32Array;
}
```

### FontMetrics

```text
// Metrics for the entire font
interface FontMetrics {
  /** font units per em */
  readonly unitsPerEm: number;
  /** Ascender (font units) */
  readonly ascender: number;
  /** Descender (font units, usually negative) */
  readonly descender: number;
  /** Line gap (font units) */
  readonly lineGap: number;
  /** OS/2 clipping ascent (usWinAscent), including MVAR hcla. */
  readonly horizontalClippingAscent: number;
  /** OS/2 clipping descent (usWinDescent), including MVAR hcld. */
  readonly horizontalClippingDescent: number;
  /** vhea ascender, including MVAR vasc; zero when vhea is absent. */
  readonly verticalAscender: number;
  /** vhea descender, including MVAR vdsc; zero when vhea is absent. */
  readonly verticalDescender: number;
  /** vhea lineGap, including MVAR vlgp; zero when vhea is absent. */
  readonly verticalLineGap: number;
  /** hhea caretSlopeRise, including MVAR hcrs. */
  readonly horizontalCaretSlopeRise: number;
  /** hhea caretSlopeRun, including MVAR hcrn. */
  readonly horizontalCaretSlopeRun: number;
  /** hhea caretOffset, including MVAR hcof. */
  readonly horizontalCaretOffset: number;
  /** vhea caretSlopeRise, including MVAR vcrs; zero when vhea is absent. */
  readonly verticalCaretSlopeRise: number;
  /** vhea caretSlopeRun, including MVAR vcrn; zero when vhea is absent. */
  readonly verticalCaretSlopeRun: number;
  /** vhea caretOffset, including MVAR vcof; zero when vhea is absent. */
  readonly verticalCaretOffset: number;
  /** Cap height (font units, from the OS/2 table) */
  readonly capHeight: number;
  /** x-height (font units, from the OS/2 table) */
  readonly xHeight: number;
  /** Italic angle (degrees) */
  readonly italicAngle: number;
  /** Underline position (font units) */
  readonly underlinePosition: number;
  /** Underline thickness (font units) */
  readonly underlineThickness: number;
  /** Strikeout position above the baseline (font units, from the OS/2 table) */
  readonly strikeoutPosition: number;
  /** Strikeout thickness (font units, from the OS/2 table) */
  readonly strikeoutSize: number;
  /** Recommended subscript em width (font units, OS/2 ySubscriptXSize) */
  readonly subscriptXSize: number;
  /** Recommended subscript em height (font units, OS/2 ySubscriptYSize) */
  readonly subscriptYSize: number;
  /** Subscript baseline shift below the baseline (font units, positive down) */
  readonly subscriptYOffset: number;
  /** Subscript horizontal offset (font units, for italic slanting) */
  readonly subscriptXOffset: number;
  /** Recommended superscript em width (font units, OS/2 ySuperscriptXSize) */
  readonly superscriptXSize: number;
  /** Recommended superscript em height (font units, OS/2 ySuperscriptYSize) */
  readonly superscriptYSize: number;
  /** Superscript baseline shift above the baseline (font units, positive up) */
  readonly superscriptYOffset: number;
  /** Superscript horizontal offset (font units) */
  readonly superscriptXOffset: number;
  /** OS/2 weight class (1..1000), derived from the active wght coordinate when present. */
  readonly weightClass: number;
  /** OS/2 width class (1..9), derived from the active wdth coordinate when present. */
  readonly widthClass: number;
  /** Whether OS/2 fsSelection USE_TYPO_METRICS selects typo line metrics. */
  readonly useTypographicMetrics: boolean;
  /** Whether the active face is oblique rather than a classic italic. */
  readonly isOblique: boolean;
  /** Whether the font is bold */
  readonly isBold: boolean;
  /** Whether the font is italic */
  readonly isItalic: boolean;
  /** Whether the font is monospace */
  readonly isMonospace: boolean;
}
```

### TextMeasurement

```text
// Text measurement result Units match the fontSize passed to measure() (usually pt)
interface TextMeasurement {
  /** Text width (pt) */
  readonly width: number;
  /** Array of advanceWidth per character (pt) */
  readonly advances: Float64Array;
}
```

## Referenced definitions (no direct import)

### ShapedMeasurement

```text
// Measurement result that also carries the shaping result, so that layout can reuse the exact glyphs it was measured with.
interface ShapedMeasurement extends TextMeasurement {
  /** Raw shaping result (values in font units) */
  shaped: ShapedGlyph[];
  /** Code point index → shaped glyph index (ligatures map several code points to one glyph) */
  cpToGlyph: Int32Array;
  /** Caller shaping options reused when a line boundary requires reshaping. */
  shapeOptions?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment'>;
}
```

## Referenced contracts

* [ParseFontOptions](containers.md)
* [Font](face.md)
* [GraphiteGlyphMetadata, GraphiteJustificationOptions](graphite.md)
* [JstfPriority, OpenTypeFeatureSetting](opentype.md)
* [MorxFeatureSelector](state.md)
