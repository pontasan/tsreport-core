---
type: reference
title: "Positioned text and shaped runs"
description: "Read fontId and fontSize from the node."
package_version: "1.0.1"
---

# Positioned text and shaped runs

Read fontId and fontSize from the node. Preserve glyph order, advances, offsets and clusters together. Regenerate layout after editing the string.

[Usage guide](../../fonts/measurement.md) · [Import rules](../lookup.md)

## Type-only exports

### RenderText

```text
// Text drawing
interface RenderText extends RenderTransparencyState {
  type: 'text';
  /** X coordinate relative to parent (pt) */
  x: number;
  /** Y coordinate relative to parent (pt) */
  y: number;
  text: string;
  /** Replacement text emitted through marked-content /ActualText. */
  actualText?: string;
  fontId: string;
  /** Font size (pt) */
  fontSize: number;
  /** Text color ("#RRGGBB") */
  color: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /** Horizontal alignment (used when the renderer positions text within the width) */
  hAlign?: 'left' | 'center' | 'right';
  /** Text block width (pt, for alignment calculation) */
  width?: number;
  /** Extra letter spacing (pt, for justify distribution) */
  letterSpacing?: number;
  /** Horizontal text scale multiplier. Default is 1. */
  horizontalScale?: number;
  /** Explicit baseline offset from this text node's Y coordinate. */
  baselineOffset?: number;
  /** Variable Font axis values */
  variation?: Record<string, number>;
  /** Writing mode */
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  /** Specify glyph IDs directly (bypasses cmap) — for math variant glyphs */
  glyphIds?: number[];
  /** Shaped glyph run produced by the layout engine (authoritative glyphs + positions) */
  glyphRun?: RenderGlyphRun;
  /** Whether to outline text (draw glyph paths) */
  outlineText?: boolean;
  /** PDF font program handling. Preview backends intentionally ignore this. */
  pdfFontMode?: 'embedded' | 'reference';
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  /** Text direction */
  direction?: 'ltr' | 'rtl';
  /** Blend mode applied while drawing this text */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this text */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this text */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
  /** Hyperlink info */
  link?: RenderLink;
  /** Structure tag (for Tagged PDF) */
  tag?: StructureTag;
}
```

### RenderGlyphRun

```text
interface RenderGlyphRun {
  /** Shaped glyph IDs (post-GSUB: ligatures, vertical alternates, etc.) */
  glyphIds: Uint16Array;
  /** Per-glyph advance (pt), spacing included */
  advances: Float64Array;
  /** Per-glyph GPOS x placement offset (pt) */
  xOffsets: Float64Array;
  /** Per-glyph GPOS y placement offset (pt, positive = up) */
  yOffsets: Float64Array;
  /** Per-glyph count of source code points (ligatures cover more than 1) */
  clusters: Uint16Array;
  /** Per-glyph zero-based source code-point cluster start used for BiDi reordering. */
  sourceClusters?: Uint32Array;
  /** UAX #50 clockwise rotation in vertical layout (0 or 90 degrees). */
  rotations?: Uint8Array;
  /** Per-glyph horizontal outline scale used by AAT stretch postcompensation. */
  xScales?: Float64Array;
  /** Per-glyph vertical outline scale used by vertical AAT stretch postcompensation. */
  yScales?: Float64Array;
  /** Per-glyph outline captured at an AAT ductile-axis value. */
  outlineOverrides?: ({
      commands: Uint8Array;
      coords: Float32Array;
  } | null)[];
  /** Non-zero IDs join contiguous glyphs that MERG requires to rasterize as one outline. */
  mergeGroups?: Uint32Array;
}
```

## Referenced contracts

* [RenderLink](shapes.md)
* [StructureTag](tags.md)
* [BlendMode, OverprintMode, RenderTransparencyState, RenderingIntent](tree.md)
