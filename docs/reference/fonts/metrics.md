---
type: reference
title: "Metrics, glyphs, shaping and measurement"
description: "FontLoadOptions, TextMeasurer, ShapeOptions, ShapedGlyph and PathCommand."
package_version: "1.1.0"
---

# Metrics, glyphs, shaping and measurement

Font metrics and glyph advances use font units. TextMeasurer measures at a point size. Track source clusters across ligatures. Follow ParseFontOptions for the fields of FontLoadOptions.

[`tsreport-core`](../lookup.md) · [Measure, shape and subset text](../../fonts/measurement.md)

## Runtime exports

### TextMeasurer

```text
// Returns point measurements with GSUB/GPOS shaping.
class TextMeasurer {
  readonly font: Font;
  constructor(font: Font);
  measure(text: string, fontSize: number, options?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment'>): TextMeasurement; // Measure the width of text Applies GSUB (ligatures, etc.) and GPOS (kerning, etc.)
  measureShaped(text: string, fontSize: number, vertical: boolean, trackingAdjustment?: number, ppem?: number, options?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment' | 'ppem'>): ShapedMeasurement; // Measure text and return the shaping result together with per-code-point advances. Performs exactly one shaping pass; the caller reuses the shaped glyphs for rendering.
  measureSimple(text: string, fontSize: number): TextMeasurement; // Measure the width of text (simplified version, no GSUB/GPOS) Kept for backward compatibility
  getLineHeight(fontSize: number): number; // Compute the line height
  getAscent(fontSize: number): number; // Get the ascender height
  getDescent(fontSize: number): number; // Get the descender depth (usually negative)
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
  cluster: number; // Zero-based input code-point index of the source cluster.
  xOffset: number;
  yOffset: number;
  xAdvance: number;
  yAdvance: number;
  componentCount: number; // For ligatures, the number of original code points this glyph replaced (default: 1)
  verticalRotation?: 0 | 90; // UAX #50 sideways presentation required after vertical substitutions.
  graphite?: GraphiteGlyphMetadata; // Graphite slot/association data when the font uses Graphite shaping.
}
```

### ShapeOptions

```text
// Shaping options
interface ShapeOptions {
  script?: string;
  language?: string; // OpenType language system or BCP 47 tag; BCP 47 selects AAT `ltag` feature type 39.
  features?: Set<string>;
  featureSettings?: readonly OpenTypeFeatureSetting[]; // Per-source-cluster OpenType feature values; later entries override earlier entries of the same tag.
  aatFeatures?: readonly MorxFeatureSelector[]; // AAT feature/setting pairs advertised by the font's `feat` table.
  graphiteFeatures?: ReadonlyMap<number, number>;
  graphiteJustification?: GraphiteJustificationOptions;
  direction?: 'horizontal' | 'vertical';
  aatBoundary?: 'text' | 'line'; // Selects AAT StartOfText/EndOfText or StartOfLine/EndOfLine state events.
  trackingAdjustment?: number; // Per-glyph tracking adjustment in font units, used by legacy kern minimum subtables.
  /** One standalone JSTF priority suggestion applied while shaping. */
  jstf?: {
    readonly priority: JstfPriority;
    readonly mode: 'shrink' | 'extend';
  };
  ppem?: number; // Device pixels per em for OpenType Device-adjusted shaping metrics.
}
```

### BitmapGlyphRenderData

```text
// Bitmap glyph data normalized for rendering. All pixel metrics are relative to the glyph origin on the baseline, with the y axis pointing up (font coordinate convention).
interface BitmapGlyphRenderData {
  image: 'png' | 'jpeg' | 'tiff' | 'mask' | 'bgra'; // Image payload kind ('mask' and 'bgra' are raw embedded bitmap data).
  data: Uint8Array; // Image bytes (PNG/JPEG/TIFF) or raw bitmap rows (mask)
  ppem: number; // Strike ppem the bitmap was selected from (pixels per em)
  ppemX: number; // Horizontal strike pixels per em.
  ppemY: number; // Vertical strike pixels per em.
  ppi?: number; // Device pixel density of the selected sbix strike.
  width: number; // Bitmap width in pixels (0 = derive from the image data; sbix carries no metrics)
  height: number; // Bitmap height in pixels (0 = derive from the image data)
  bearingX: number; // Horizontal offset from the origin to the bitmap's left edge (px)
  bottom: number; // Vertical offset from the baseline to the bitmap's bottom edge (px, y-up)
  bitDepth?: number; // mask only: bits per pixel (1/2/4/8)
  bitAligned?: boolean; // mask only: rows are bit-aligned (formats 2/5/7) instead of byte-aligned
  drawOutlines?: boolean; // Draw the scalable outline over the bitmap, as requested by sbix flags bit 1.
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
  defaultSelector: number | null; // Selector equivalent to applying no setting, for exclusive features.
  settings: readonly AatFeatureSettingDescription[];
}
```

### AatFeatureSettingDescription

```text
interface AatFeatureSettingDescription {
  selector: number;
  nameId: number;
  name: string | null;
  languageTag: string | null; // BCP 47 tag for feature type 39 selectors; null for selector 0 and other feature types.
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
  readonly xPpem: number; // Horizontal and vertical pixels per em used for this device decision.
  readonly yPpem: number;
  readonly advanceWidthPixels: number; // Integer horizontal advance selected for raster layout.
  readonly advanceSource: 'linear' | 'hdmx' | 'interpreter';
  readonly linearAdvance: boolean; // Whether LTSH/head semantics permit linear advance scaling at this size.
  /** Font-wide raster clipping bounds in pixels. */
  readonly verticalBounds: {
    readonly yMax: number;
    readonly yMin: number;
  };
  readonly verticalBoundsSource: 'scaled' | 'VDMX';
  readonly gaspBehavior: number | null; // Raw gasp flags, or null when the font leaves the rasterizer policy unspecified.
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
  readonly glyphId: number; // Glyph ID
  readonly outline: GlyphOutline; // Outline data (composite glyphs resolved)
  readonly advanceWidth: number; // Horizontal advance width (font units)
  readonly lsb: number; // Left side bearing (font units)
  readonly xMin: number; // Bounding box: xMin
  readonly yMin: number; // Bounding box: yMin
  readonly xMax: number; // Bounding box: xMax
  readonly yMax: number; // Bounding box: yMax
}
```

### GlyphOutline

```text
// Glyph outline data Stored in typed arrays to save memory
interface GlyphOutline {
  readonly commands: Uint8Array; // Path command sequence
  readonly coords: Float32Array; // Coordinate values (stored in order, corresponding to commands)
}
```

### FontMetrics

```text
// Metrics for the entire font
interface FontMetrics {
  readonly unitsPerEm: number; // font units per em
  readonly ascender: number; // Ascender (font units)
  readonly descender: number; // Descender (font units, usually negative)
  readonly lineGap: number; // Line gap (font units)
  readonly horizontalClippingAscent: number; // OS/2 clipping ascent (usWinAscent), including MVAR hcla.
  readonly horizontalClippingDescent: number; // OS/2 clipping descent (usWinDescent), including MVAR hcld.
  readonly verticalAscender: number; // vhea ascender, including MVAR vasc; zero when vhea is absent.
  readonly verticalDescender: number; // vhea descender, including MVAR vdsc; zero when vhea is absent.
  readonly verticalLineGap: number; // vhea lineGap, including MVAR vlgp; zero when vhea is absent.
  readonly horizontalCaretSlopeRise: number; // hhea caretSlopeRise, including MVAR hcrs.
  readonly horizontalCaretSlopeRun: number; // hhea caretSlopeRun, including MVAR hcrn.
  readonly horizontalCaretOffset: number; // hhea caretOffset, including MVAR hcof.
  readonly verticalCaretSlopeRise: number; // vhea caretSlopeRise, including MVAR vcrs; zero when vhea is absent.
  readonly verticalCaretSlopeRun: number; // vhea caretSlopeRun, including MVAR vcrn; zero when vhea is absent.
  readonly verticalCaretOffset: number; // vhea caretOffset, including MVAR vcof; zero when vhea is absent.
  readonly capHeight: number; // Cap height (font units, from the OS/2 table)
  readonly xHeight: number; // x-height (font units, from the OS/2 table)
  readonly italicAngle: number; // Italic angle (degrees)
  readonly underlinePosition: number; // Underline position (font units)
  readonly underlineThickness: number; // Underline thickness (font units)
  readonly strikeoutPosition: number; // Strikeout position above the baseline (font units, from the OS/2 table)
  readonly strikeoutSize: number; // Strikeout thickness (font units, from the OS/2 table)
  readonly subscriptXSize: number; // Recommended subscript em width (font units, OS/2 ySubscriptXSize)
  readonly subscriptYSize: number; // Recommended subscript em height (font units, OS/2 ySubscriptYSize)
  readonly subscriptYOffset: number; // Subscript baseline shift below the baseline (font units, positive down)
  readonly subscriptXOffset: number; // Subscript horizontal offset (font units, for italic slanting)
  readonly superscriptXSize: number; // Recommended superscript em width (font units, OS/2 ySuperscriptXSize)
  readonly superscriptYSize: number; // Recommended superscript em height (font units, OS/2 ySuperscriptYSize)
  readonly superscriptYOffset: number; // Superscript baseline shift above the baseline (font units, positive up)
  readonly superscriptXOffset: number; // Superscript horizontal offset (font units)
  readonly weightClass: number; // OS/2 weight class (1..1000), derived from the active wght coordinate when present.
  readonly widthClass: number; // OS/2 width class (1..9), derived from the active wdth coordinate when present.
  readonly useTypographicMetrics: boolean; // Whether OS/2 fsSelection USE_TYPO_METRICS selects typo line metrics.
  readonly isOblique: boolean; // Whether the active face is oblique rather than a classic italic.
  readonly isBold: boolean; // Whether the font is bold
  readonly isItalic: boolean; // Whether the font is italic
  readonly isMonospace: boolean; // Whether the font is monospace
}
```

### TextMeasurement

```text
// Text measurement result Units match the fontSize passed to measure() (usually pt)
interface TextMeasurement {
  readonly width: number; // Text width (pt)
  readonly advances: Float64Array; // Array of advanceWidth per character (pt)
}
```

## Referenced definitions (no direct import)

### ShapedMeasurement (local to TextMeasurer)

```text
// Measurement result that also carries the shaping result, so that layout can reuse the exact glyphs it was measured with.
interface ShapedMeasurement extends TextMeasurement {
  shaped: ShapedGlyph[]; // Raw shaping result (values in font units)
  cpToGlyph: Int32Array; // Code point index → shaped glyph index (ligatures map several code points to one glyph)
  shapeOptions?: Omit<ShapeOptions, 'direction' | 'trackingAdjustment'>; // Caller shaping options reused when a line boundary requires reshaping.
}
```

## Referenced contracts

* [ParseFontOptions](containers.md)
* [Font](face.md)
* [GraphiteGlyphMetadata, GraphiteJustificationOptions](graphite.md)
* [JstfPriority, OpenTypeFeatureSetting](opentype.md)
* [MorxFeatureSelector](state.md)
