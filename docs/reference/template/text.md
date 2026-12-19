---
type: reference
title: "Styles, text and form controls"
description: "Apply a named style to select the font and writing mode."
package_version: "1.0.3"
---

# Styles, text and form controls

Apply a named style to select the font and writing mode. TextProperties describes element options. Check the guide for conditional properties that the released runtime ignores. Conditional styles ignore underline, strikethrough, vAlign and opacity in this release.

[Usage guide](../../elements/text.md) · [Import rules](../lookup.md)

## Type-only exports

### StyleDef

```text
interface StyleDef {
  name: string;
  parentStyle?: string;
  isDefault?: boolean;
  fontFamily?: string;
  /** Font size (pt) */
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /** Foreground color ("#RRGGBB" or "#RRGGBBAA") */
  forecolor?: string;
  /** Background color */
  backcolor?: string;
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  /** Text rotation (degrees) */
  rotation?: 0 | 90 | 180 | 270;
  padding?: Padding;
  border?: BorderDef;
  /** Display mode */
  mode?: 'opaque' | 'transparent';
  /** Opacity (0.0-1.0) */
  opacity?: number;
  /** Variable Font axis values (e.g. { wght: 700, wdth: 75 }) */
  variation?: Record<string, number>;
  /** Writing mode */
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  conditionalStyles?: ConditionalStyleDef[];
  /** Text direction (ltr/rtl/auto) */
  direction?: 'ltr' | 'rtl' | 'auto';
  /** OpenType script tag used for shaping. */
  openTypeScript?: string;
  /** OpenType language-system tag used for shaping. */
  openTypeLanguage?: string;
  /** Global OpenType feature values; zero disables and type 3 uses one-based alternate indices. */
  openTypeFeatures?: Record<string, number>;
}
```

### LineSpacingDef

```text
interface LineSpacingDef {
  type: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum';
  /** Value for fixed/minimum/proportional */
  value?: number;
}
```

### Padding

```text
interface Padding {
  /** Top padding (pt) */
  top?: number;
  /** Bottom padding (pt) */
  bottom?: number;
  /** Left padding (pt) */
  left?: number;
  /** Right padding (pt) */
  right?: number;
}
```

### BorderDef

```text
interface BorderDef {
  /** Line width (pt) */
  width?: number;
  color?: string;
  style?: 'solid' | 'dashed' | 'dotted';
  top?: BorderSideDef | null;
  bottom?: BorderSideDef | null;
  left?: BorderSideDef | null;
  right?: BorderSideDef | null;
}
```

### StaticTextDef

```text
interface StaticTextDef extends ElementBase, TextProperties {
  type: 'staticText';
  text: string;
  /** Replacement text from a PDF marked-content /ActualText property. */
  actualText?: string;
  /** Hyperlink */
  hyperlink?: HyperlinkDef;
  /** Anchor name (destination for bookmarks/local links) */
  anchorName?: string;
  /** Bookmark hierarchy level (1-6, used for the PDF outline) */
  bookmarkLevel?: number;
}
```

### FormFieldDef

```text
interface FormFieldDef extends ElementBase, TextProperties {
  type: 'formField';
  fieldType: FormFieldType;
  /** Fully qualified field name. Unique per document, except radio buttons that share a name form one exclusive group. */
  fieldName: string;
  /** Initial value (text/dropdown/listbox: selected value; expression-evaluated) */
  value?: Expression;
  /** Initial checked state (checkbox/radio; expression-evaluated) */
  checked?: Expression;
  /** On-state export value (checkbox/radio; default 'Yes'). Distinguishes radio buttons in a group. */
  exportValue?: string;
  /** Choices (dropdown/listbox) */
  options?: FormFieldOption[];
  /** Allow free text entry in addition to the choices (dropdown → combo) */
  editable?: boolean;
  /** Allow selecting multiple options (listbox) */
  multiSelect?: boolean;
  /** Button caption (pushbutton) */
  caption?: string;
  /** URI opened when the pushbutton is activated */
  action?: string;
  multiline?: boolean;
  readOnly?: boolean;
  required?: boolean;
  noExport?: boolean;
  password?: boolean;
  fileSelect?: boolean;
  doNotSpellCheck?: boolean;
  doNotScroll?: boolean;
  comb?: boolean;
  richText?: string;
  richTextStream?: Uint8Array;
  defaultStyle?: string;
  valueStream?: Uint8Array;
  defaultValue?: string;
  sort?: boolean;
  commitOnSelectionChange?: boolean;
  radiosInUnison?: boolean;
  /** Field /AA actions (K/F/V/C). Core preserves JavaScript but does not execute it. */
  additionalActions?: Partial<Record<'K' | 'F' | 'V' | 'C', PdfActionDef>>;
  calculationOrder?: number;
  maxLength?: number;
  /** Border color (#RRGGBB; omit for no border) */
  borderColor?: string;
  /** Background color (#RRGGBB; omit for transparent) */
  backgroundColor?: string;
}
```

### TextFieldDef

```text
interface TextFieldDef extends ElementBase, TextProperties {
  type: 'textField';
  expression: Expression;
  pattern?: string;
  blankWhenNull?: boolean;
  stretchWithOverflow?: boolean;
  evaluationTime?: 'now' | 'band' | 'column' | 'page' | 'group' | 'report' | 'auto';
  evaluationGroup?: string;
  textTruncate?: 'none' | 'truncate' | 'ellipsisChar' | 'ellipsisWord';
  /** Hyperlink */
  hyperlink?: HyperlinkDef;
  /** Anchor name (destination for bookmarks/local links) */
  anchorName?: string;
  /** Bookmark hierarchy level (1-6, used for the PDF outline) */
  bookmarkLevel?: number;
}
```

## Referenced definitions (no direct import)

### LineSpacingDef (local shape)

Used by the standalone [text layout options](../reports/text.md).

```text
interface LineSpacingDef {
  /** Line spacing mode */
  type: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum';
  /** Value used for fixed/minimum/proportional */
  value?: number;
}
```

### ConditionalStyleDef

```text
interface ConditionalStyleDef {
  condition: Expression;
  fontFamily?: string;
  /** Font size (pt) */
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  forecolor?: string;
  backcolor?: string;
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  opacity?: number;
  openTypeScript?: string;
  openTypeLanguage?: string;
  openTypeFeatures?: Record<string, number>;
}
```

### BorderSideDef

```text
interface BorderSideDef {
  /** Line width (pt) */
  width: number;
  color: string;
  style: 'solid' | 'dashed' | 'dotted';
}
```

### TextProperties

```text
// Paragraph properties common to text elements
interface TextProperties {
  paragraph?: ParagraphDef;
  markup?: 'none' | 'styled' | 'html';
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  /** Text rotation (degrees: 0, 90, 180, 270) */
  rotation?: 0 | 90 | 180 | 270;
  /** Line spacing settings */
  lineSpacing?: LineSpacingDef;
  /** Letter spacing (pt) */
  letterSpacing?: number;
  /** AAT trak track value for font-provided size-dependent tracking */
  tracking?: number;
  /** Word spacing (pt, extra width for space characters) */
  wordSpacing?: number;
  /** Horizontal text scale multiplier. Default is 1. */
  horizontalScale?: number;
  /** Explicit baseline offset from the element top. PDF import uses this to preserve the source text matrix. */
  baselineOffset?: number;
  /** First line indent (pt) */
  firstLineIndent?: number;
  /** Left indent (pt) */
  leftIndent?: number;
  /** Right indent (pt) */
  rightIndent?: number;
  /** Padding */
  padding?: Padding;
  /** Text direction */
  direction?: 'ltr' | 'rtl' | 'auto';
  /** OpenType script tag used for shaping. */
  openTypeScript?: string;
  /** OpenType language-system tag used for shaping. */
  openTypeLanguage?: string;
  /** Global OpenType feature values; zero disables and type 3 uses one-based alternate indices. */
  openTypeFeatures?: Record<string, number>;
  /** Auto-shrink text: reduce font size to fit within element width/height */
  shrinkToFit?: boolean;
  /** Minimum font size when shrinkToFit is set (pt, default: 4) */
  minFontSize?: number;
  /** Dynamically fit element width to text width */
  fitWidth?: boolean;
  /** Whether to outline text (convert to paths) (default: false) */
  outlineText?: boolean;
  /** PDF font program handling. `reference` emits a non-embedded system-font reference. */
  pdfFontMode?: 'embedded' | 'reference';
  /** PDF text paint semantics preserved on import. Defaults to fill. */
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke';
  /** Stroking colour for stroke/fillStroke text. */
  textStrokeColor?: string;
  /** Text outline width in points. */
  textStrokeWidth?: number;
  /** Tab stop definitions */
  tabStops?: TabStopDef[];
  /** Default tab interval (pt). 40pt when unspecified */
  tabStopWidth?: number;
  /** Text wrapping (default: true — undefined means wrapping enabled) */
  wrap?: boolean;
}
```

### FormFieldType

```text
// Field type of a form field. Maps to the PDF /FT + flags.
type FormFieldType = 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature';
```

### FormFieldOption

```text
// One choice in a dropdown/listbox field.
interface FormFieldOption {
  /** Export value stored in the field's /V */
  value: string;
  /** Display label (defaults to `value`) */
  label?: string;
}
```

### TabStopDef

```text
// Tab stop definition
interface TabStopDef {
  /** Tab position (pt) */
  position: number;
  /** Tab alignment (default: left) */
  alignment?: 'left' | 'center' | 'right';
}
```

## Referenced contracts

* [PdfActionDef](actions.md)
* [ElementBase, Expression, HyperlinkDef](elements.md)
* [ParagraphDef](structure.md)
