---
type: reference
title: "Positioned text and shaped runs"
description: "RenderText, RenderGlyphRun, advances, offsets and clusters."
package_version: "1.0.4"
---

# Positioned text and shaped runs

Use the node’s fontId and fontSize. Preserve glyph order, advances, offsets and clusters together. Regenerate layout after editing source text.

[`tsreport-core`](../lookup.md) · [Measure, shape and subset text](../../fonts/measurement.md)

## Type-only exports

### RenderText

```text
// Text drawing
interface RenderText extends RenderTransparencyState {
  type: 'text';
  x: number; // X coordinate relative to parent (pt)
  y: number; // Y coordinate relative to parent (pt)
  text: string;
  actualText?: string; // Replacement text emitted through marked-content /ActualText.
  fontId: string;
  fontSize: number; // Font size (pt)
  color: string; // Text color ("#RRGGBB")
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  hAlign?: 'left' | 'center' | 'right'; // Horizontal alignment (used when the renderer positions text within the width)
  width?: number; // Text block width (pt, for alignment calculation)
  letterSpacing?: number; // Extra letter spacing (pt, for justify distribution)
  horizontalScale?: number; // Horizontal text scale multiplier. Default is 1.
  baselineOffset?: number; // Explicit baseline offset from this text node's Y coordinate.
  variation?: Record<string, number>; // Variable Font axis values
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  glyphIds?: number[]; // Specify glyph IDs directly (bypasses cmap) — for math variant glyphs
  glyphRun?: RenderGlyphRun; // Shaped glyph run produced by the layout engine (authoritative glyphs + positions)
  outlineText?: boolean; // Whether to outline text (draw glyph paths)
  pdfFontMode?: 'embedded' | 'reference'; // PDF font program handling. Preview backends intentionally ignore this.
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  direction?: 'ltr' | 'rtl';
  blendMode?: BlendMode; // Blend mode applied while drawing this text
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this text
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this text
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
  link?: RenderLink; // Hyperlink info
  tag?: StructureTag; // Structure tag (for Tagged PDF)
}
```

### RenderGlyphRun

```text
interface RenderGlyphRun {
  glyphIds: Uint16Array; // Shaped glyph IDs (post-GSUB: ligatures, vertical alternates, etc.)
  advances: Float64Array; // Per-glyph advance (pt), spacing included
  xOffsets: Float64Array; // Per-glyph GPOS x placement offset (pt)
  yOffsets: Float64Array; // Per-glyph GPOS y placement offset (pt, positive = up)
  clusters: Uint16Array; // Per-glyph count of source code points (ligatures cover more than 1)
  sourceClusters?: Uint32Array; // Per-glyph zero-based source code-point cluster start used for BiDi reordering.
  rotations?: Uint8Array; // UAX #50 clockwise rotation in vertical layout (0 or 90 degrees).
  xScales?: Float64Array; // Per-glyph horizontal outline scale used by AAT stretch postcompensation.
  yScales?: Float64Array; // Per-glyph vertical outline scale used by vertical AAT stretch postcompensation.
  /** Per-glyph outline captured at an AAT ductile-axis value. */
  outlineOverrides?: ({
    commands: Uint8Array;
    coords: Float32Array;
  } | null)[];
  mergeGroups?: Uint32Array; // Non-zero IDs join contiguous glyphs that MERG requires to rasterize as one outline.
}
```

## Referenced contracts

* [RenderLink](shapes.md)
* [StructureTag](tags.md)
* [BlendMode, OverprintMode, RenderTransparencyState, RenderingIntent](tree.md)
