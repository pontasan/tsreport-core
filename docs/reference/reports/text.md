---
type: reference
title: "Fit text in a box"
description: "Use layoutText for measured lines and renderTextToGroup for a drawable node."
package_version: "1.0.1"
---

# Fit text in a box

Use layoutText for measured lines and renderTextToGroup for a drawable node. Set maxWidth in points. Include padding when comparing measured content to the element box.

[Usage guide](../../fonts/measurement.md) · [Import rules](../lookup.md)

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
  /** Maximum line width (pt) */
  maxWidth: number;
  /** Maximum height (pt, 0 = unlimited) */
  maxHeight?: number;
  /** Horizontal alignment */
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  /** Vertical alignment */
  vAlign?: 'top' | 'middle' | 'bottom';
  /** Line spacing settings */
  lineSpacing?: LineSpacingDef;
  /** Letter spacing (pt) */
  letterSpacing?: number;
  /** AAT trak track value. Converted from FUnits to pt and added per glyph. */
  tracking?: number;
  /** Word spacing (pt, extra width added to space characters) */
  wordSpacing?: number;
  /** Horizontal text scale multiplier. Default is 1. */
  horizontalScale?: number;
  /** First-line indent (pt) */
  firstLineIndent?: number;
  /** Left indent (pt) */
  leftIndent?: number;
  /** Right indent (pt) */
  rightIndent?: number;
  /** Text truncation */
  textTruncate?: 'none' | 'truncate' | 'ellipsisChar' | 'ellipsisWord';
  /** Whether to stretch the element on overflow */
  stretchWithOverflow?: boolean;
  /** Element height (pt, used for vAlign/truncate calculations) */
  elementHeight?: number;
  /** Text direction */
  direction?: 'ltr' | 'rtl' | 'auto';
  /** Writing mode */
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  /** Tab stop definitions */
  tabStops?: {
      position: number;
      alignment?: 'left' | 'center' | 'right';
  }[];
  /** Default tab interval (pt). Defaults to 40pt when unspecified */
  tabStopWidth?: number;
  /** Unicode normalization applied before layout. Defaults to NFC. */
  unicodeNormalization?: UnicodeNormalizationForm | 'none';
  /** Device pixels per em used to resolve OpenType Device adjustments in layout metrics. */
  devicePpem?: number;
  /** OpenType script tag used to select script-specific JSTF data. */
  openTypeScript?: string;
  /** OpenType language-system tag used to select language-specific JSTF data. */
  openTypeLanguage?: string;
  /** OpenType feature values applied globally during measurement, line breaking, and rendering. */
  openTypeFeatures?: Readonly<Record<string, number>>;
}
```

### TextLayoutResult

```text
interface TextLayoutResult {
  /** The broken lines */
  lines: LayoutLine[];
  /** Total text height (pt) */
  totalHeight: number;
  /** Whether truncation occurred */
  truncated: boolean;
}
```

### LayoutLine

```text
interface LayoutLine {
  /** Line text */
  text: string;
  /** Line width (pt) */
  width: number;
  /** Line Y coordinate (relative to element top, pt) */
  y: number;
  /** Column X coordinate (for vertical writing, relative to element right/left edge) */
  x?: number;
  /** Extra width between characters when justified (pt) */
  justifySpacing?: number;
  /** Base direction of the line */
  direction?: 'ltr' | 'rtl';
  /** Tab-separated segments (only for lines containing tab characters) */
  segments?: {
      text: string;
      x: number;
      run?: RenderGlyphRun;
  }[];
  /** Shaped glyph run for this line (advances include letter/word/justify spacing) */
  run?: RenderGlyphRun;
  /** Visual inline-axis caret stops, including OpenType GDEF and AAT lcar ligature divisions. */
  caretPositions?: Float64Array;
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
