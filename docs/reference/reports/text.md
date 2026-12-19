---
type: reference
title: "Fit text in a box"
description: "layoutText, TextLayoutOptions, truncation and renderTextToGroup."
package_version: "1.0.4"
---

# Fit text in a box

Use layoutText for measured lines and renderTextToGroup for a drawable node. Set maxWidth in pt. Account for padding when comparing measurements to the element box.

[`tsreport-core`](../lookup.md) · [Measure, shape and subset text](../../fonts/measurement.md)

## Runtime exports

### layoutText

```text
// Splits text into lines
function layoutText(text: string, measurer: TextMeasurer, fontSize: number, options: TextLayoutOptions): TextLayoutResult;
```

### renderTextToGroup

```text
function renderTextToGroup(text: string, elem: TextContentElement, style: TextContentStyle, measurer: TextMeasurer | null, stretchWithOverflow: boolean): RenderNode;
```

## Type-only exports

### TextLayoutOptions

```text
interface TextLayoutOptions {
  maxWidth: number; // Maximum line width (pt)
  maxHeight?: number; // Maximum height (pt, 0 = unlimited)
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  lineSpacing?: LineSpacingDef;
  letterSpacing?: number; // Letter spacing (pt)
  tracking?: number; // AAT trak track value. Converted from FUnits to pt and added per glyph.
  wordSpacing?: number; // Word spacing (pt, extra width added to space characters)
  horizontalScale?: number; // Horizontal text scale multiplier. Default is 1.
  firstLineIndent?: number; // First-line indent (pt)
  leftIndent?: number; // Left indent (pt)
  rightIndent?: number; // Right indent (pt)
  textTruncate?: 'none' | 'truncate' | 'ellipsisChar' | 'ellipsisWord'; // Text truncation
  stretchWithOverflow?: boolean; // Whether to stretch the element on overflow
  elementHeight?: number; // Element height (pt, used for vAlign/truncate calculations)
  direction?: 'ltr' | 'rtl' | 'auto';
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  tabStops?: {
    position: number;
    alignment?: 'left' | 'center' | 'right';
  }[];
  tabStopWidth?: number; // Default tab interval (pt). Defaults to 40pt when unspecified
  unicodeNormalization?: UnicodeNormalizationForm | 'none'; // Unicode normalization applied before layout. Defaults to NFC.
  devicePpem?: number; // Device pixels per em used to resolve OpenType Device adjustments in layout metrics.
  openTypeScript?: string; // OpenType script tag used to select script-specific JSTF data.
  openTypeLanguage?: string; // OpenType language-system tag used to select language-specific JSTF data.
  openTypeFeatures?: Readonly<Record<string, number>>; // OpenType feature values applied globally during measurement, line breaking, and rendering.
}
```

### TextLayoutResult

```text
interface TextLayoutResult {
  lines: LayoutLine[]; // The broken lines
  totalHeight: number; // Total text height (pt)
  truncated: boolean; // Whether truncation occurred
}
```

### LayoutLine

```text
interface LayoutLine {
  text: string; // Line text
  width: number; // Line width (pt)
  y: number; // Line Y coordinate (relative to element top, pt)
  x?: number; // Column X coordinate (for vertical writing, relative to element right/left edge)
  justifySpacing?: number; // Extra width between characters when justified (pt)
  direction?: 'ltr' | 'rtl'; // Base direction of the line
  /** Tab-separated segments (only for lines containing tab characters) */
  segments?: {
    text: string;
    x: number;
    run?: RenderGlyphRun;
  }[];
  run?: RenderGlyphRun; // Shaped glyph run for this line (advances include letter/word/justify spacing)
  caretPositions?: Float64Array; // Visual inline-axis caret stops, including OpenType GDEF and AAT lcar ligature divisions.
}
```

### TextContentStyle

```text
// Style information passed to renderTextToGroup.
interface TextContentStyle {
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  forecolor: string;
  hAlign: 'left' | 'center' | 'right' | 'justify';
  vAlign: 'top' | 'middle' | 'bottom';
  padding?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  variation?: Record<string, number>;
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  direction?: 'ltr' | 'rtl' | 'auto';
  openTypeScript?: string;
  openTypeLanguage?: string;
  openTypeFeatures?: Record<string, number>;
  outlineText?: boolean;
  pdfFontMode?: 'embedded' | 'reference';
}
```

### TextContentElement

```text
interface TextContentElement {
  x: number;
  y: number;
  width: number;
  height: number;
  actualText?: string;
  hAlign?: string;
  vAlign?: string;
  lineSpacing?: any;
  letterSpacing?: number;
  tracking?: number;
  wordSpacing?: number;
  horizontalScale?: number;
  baselineOffset?: number;
  firstLineIndent?: number;
  leftIndent?: number;
  rightIndent?: number;
  padding?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  textTruncate?: string;
  shrinkToFit?: boolean;
  minFontSize?: number;
  fitWidth?: boolean;
  tabStops?: {
    position: number;
    alignment?: 'left' | 'center' | 'right';
  }[];
  tabStopWidth?: number;
  direction?: 'ltr' | 'rtl' | 'auto';
  openTypeScript?: string;
  openTypeLanguage?: string;
  openTypeFeatures?: Record<string, number>;
  wrap?: boolean;
  outlineText?: boolean;
  pdfFontMode?: 'embedded' | 'reference';
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  blendMode?: BlendMode;
  overprintFill?: boolean;
  overprintStroke?: boolean;
  overprintMode?: OverprintMode;
}
```

## Referenced contracts

* [TextMeasurer](../fonts/metrics.md)
* [RenderGlyphRun](../render/text.md)
* [BlendMode, OverprintMode, RenderNode](../render/tree.md)
* [UnicodeNormalizationForm](unicode.md)
* [LineSpacingDef](../template/text.md)
