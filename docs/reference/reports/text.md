---
type: reference
title: "Fit text in a box"
description: "layoutText, TextLayoutOptions, truncation and renderTextToGroup."
package_version: "1.4.0"
---

# Fit text in a box

Use layoutText for measured lines and renderTextToGroup for a drawable node. Set maxWidth in pt. Account for padding when comparing measurements to the element box.

[`tsreport-core`](../lookup.md) · [Measure, shape and subset text](../../fonts/measurement.md)

## Tab fields

Horizontal text and flow paragraphs use the same [tab stop definition](../template/text.md). Use a literal `\t` between fields. Each stop is in points from the start of the indented line. Set `alignment` to `left` (default), `center`, `right` or `decimal`. The first matching `alignOn` character starts at a decimal stop. It defaults to `.` and accepts one Unicode code point. Without a match the field ends at the stop. Flow keeps each inline atom, including ruby, intact.

* Each tab chooses the closest position strictly ahead of the current line width. The first definition at a tied position wins. After the last explicit stop the next multiple of `tabStopWidth` applies (default 40 pt). Positions must be finite and nonnegative. The interval must be finite and positive.
* Alignment uses only the part of the field on that line, ending at the next tab or line break. The field cannot start before the end of preceding content. Tabs remain fixed during justification. For measured results, add each segment's `x` to the line origin. Draw its `run` there.
* Example for a quantity and a total in a 180 pt box. Use `text: "Qty\t9.50\t1,234"` with `tabStops: [{ position: 80, alignment: "decimal" }, { position: 180, alignment: "right" }]`. Set `alignOn: ","` in the first stop to align a decimal comma.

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
  tabStops?: TabStopDef[];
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

With a measurer, `renderTextToGroup` selects regular (400) or bold (700) before shaping if the variable font supports the requested weight. Regular text preserves an explicitly selected font instance. Bold text keeps an already bold face. An explicit `variation.wght` takes precedence. Other axes in the style are retained. Measure and render with the same font. Embedded PDF text uses a static subset per distinct set of axis coordinates, including its own glyph mapping, widths and Unicode map.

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
  tabStops?: TabStopDef[];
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

See [TabStopDef](../template/text.md#tabstopdef-local-to-textproperties-and-textlayoutoptions) for tab stop fields.
