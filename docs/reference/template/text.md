---
type: reference
title: "Styles, text and form controls"
description: "StyleDef, StaticTextDef, TextFieldDef, FormFieldDef and shared text properties."
package_version: "1.1.0"
---

# Styles, text and form controls

Select typography via style. TextProperties holds shared element options. Conditional overrides apply in order. Explicit element colors take precedence.

[`tsreport-core`](../lookup.md) · [Text and styles](../../elements/text.md)

## Type-only exports

### StyleDef

```text
interface StyleDef {
  name: string;
  parentStyle?: string;
  isDefault?: boolean;
  fontFamily?: string;
  fontSize?: number; // Font size (pt)
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  forecolor?: string; // Foreground color ("#RRGGBB" or "#RRGGBBAA")
  backcolor?: string; // Background color
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  rotation?: 0 | 90 | 180 | 270; // Text rotation (degrees)
  padding?: Padding;
  border?: BorderDef;
  mode?: 'opaque' | 'transparent';
  opacity?: number;
  variation?: Record<string, number>; // Variable Font axis values (e.g. { wght: 700, wdth: 75 })
  writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  conditionalStyles?: ConditionalStyleDef[];
  direction?: 'ltr' | 'rtl' | 'auto'; // Text direction (ltr/rtl/auto)
  openTypeScript?: string; // OpenType script tag used for shaping.
  openTypeLanguage?: string; // OpenType language-system tag used for shaping.
  openTypeFeatures?: Record<string, number>; // Global OpenType feature values; zero disables and type 3 uses one-based alternate indices.
}
```

### LineSpacingDef

```text
interface LineSpacingDef {
  type: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum';
  value?: number; // Value for fixed/minimum/proportional
}
```

### Padding

```text
interface Padding {
  top?: number; // Top padding (pt)
  bottom?: number; // Bottom padding (pt)
  left?: number; // Left padding (pt)
  right?: number; // Right padding (pt)
}
```

### BorderDef

```text
interface BorderDef {
  width?: number; // Line width (pt)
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
  actualText?: string; // Replacement text from a PDF marked-content /ActualText property.
  hyperlink?: HyperlinkDef;
  anchorName?: string; // Anchor name (destination for bookmarks/local links)
  bookmarkLevel?: number; // Bookmark hierarchy level (1-6, used for the PDF outline)
}
```

### FormFieldDef

```text
interface FormFieldDef extends ElementBase, TextProperties {
  type: 'formField';
  fieldType: FormFieldType;
  fieldName: string; // Fully qualified field name. Unique per document, except radio buttons that share a name form one exclusive group.
  value?: Expression; // Initial value (text/dropdown/listbox: selected value; expression-evaluated)
  checked?: Expression; // Initial checked state (checkbox/radio; expression-evaluated)
  exportValue?: string; // On-state export value (checkbox/radio; default 'Yes'). Distinguishes radio buttons in a group.
  options?: FormFieldOption[]; // Choices (dropdown/listbox)
  editable?: boolean; // Allow free text entry in addition to the choices (dropdown → combo)
  multiSelect?: boolean; // Allow selecting multiple options (listbox)
  caption?: string; // Button caption (pushbutton)
  action?: string; // URI opened when the pushbutton is activated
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
  additionalActions?: Partial<Record<'K' | 'F' | 'V' | 'C', PdfActionDef>>; // Field /AA actions (K/F/V/C). Core preserves JavaScript but does not execute it.
  calculationOrder?: number;
  maxLength?: number;
  borderColor?: string; // Border color (#RRGGBB; omit for no border)
  backgroundColor?: string; // Background color (#RRGGBB; omit for transparent)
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
  hyperlink?: HyperlinkDef;
  anchorName?: string; // Anchor name (destination for bookmarks/local links)
  bookmarkLevel?: number; // Bookmark hierarchy level (1-6, used for the PDF outline)
}
```

## Referenced definitions (no direct import)

### LineSpacingDef (local to TextLayoutOptions)

Used by standalone [TextLayoutOptions](../reports/text.md). Import the public LineSpacingDef above for template text.

```text
interface LineSpacingDef {
  type: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum'; // Line spacing mode
  value?: number; // Value used for fixed/minimum/proportional
}
```

### ConditionalStyleDef (local to StyleDef)

```text
interface ConditionalStyleDef {
  condition: Expression;
  fontFamily?: string;
  fontSize?: number; // Font size (pt)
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

### BorderSideDef (local to BorderDef)

```text
interface BorderSideDef {
  width: number; // Line width (pt)
  color: string;
  style: 'solid' | 'dashed' | 'dotted';
}
```

### TextProperties (local to StaticTextDef)

```text
// Paragraph properties common to text elements
interface TextProperties {
  paragraph?: ParagraphDef;
  markup?: 'none' | 'styled' | 'html';
  hAlign?: 'left' | 'center' | 'right' | 'justify';
  vAlign?: 'top' | 'middle' | 'bottom';
  rotation?: 0 | 90 | 180 | 270; // Text rotation (degrees: 0, 90, 180, 270)
  lineSpacing?: LineSpacingDef;
  letterSpacing?: number; // Letter spacing (pt)
  tracking?: number; // AAT trak track value for font-provided size-dependent tracking
  wordSpacing?: number; // Word spacing (pt, extra width for space characters)
  horizontalScale?: number; // Horizontal text scale multiplier. Default is 1.
  baselineOffset?: number; // Explicit baseline offset from the element top. PDF import uses this to preserve the source text matrix.
  firstLineIndent?: number; // First line indent (pt)
  leftIndent?: number; // Left indent (pt)
  rightIndent?: number; // Right indent (pt)
  padding?: Padding;
  direction?: 'ltr' | 'rtl' | 'auto';
  openTypeScript?: string; // OpenType script tag used for shaping.
  openTypeLanguage?: string; // OpenType language-system tag used for shaping.
  openTypeFeatures?: Record<string, number>; // Global OpenType feature values; zero disables and type 3 uses one-based alternate indices.
  shrinkToFit?: boolean; // Auto-shrink text: reduce font size to fit within element width/height
  minFontSize?: number; // Minimum font size when shrinkToFit is set (pt, default: 4)
  fitWidth?: boolean; // Dynamically fit element width to text width
  outlineText?: boolean; // Whether to outline text (convert to paths) (default: false)
  pdfFontMode?: 'embedded' | 'reference'; // PDF font program handling. `reference` emits a non-embedded system-font reference.
  textPaintMode?: 'fill' | 'stroke' | 'fillStroke'; // PDF text paint semantics preserved on import. Defaults to fill.
  textStrokeColor?: string; // Stroking colour for stroke/fillStroke text.
  textStrokeWidth?: number; // Text outline width in points.
  tabStops?: TabStopDef[];
  tabStopWidth?: number; // Default tab interval (pt). 40pt when unspecified
  wrap?: boolean; // Text wrapping (default: true — undefined means wrapping enabled)
}
```

### FormFieldType (local to FormFieldDef)

```text
// Field type of a form field. Maps to the PDF /FT + flags.
type FormFieldType = 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature';
```

### FormFieldOption (local to FormFieldDef)

```text
// One choice in a dropdown/listbox field.
interface FormFieldOption {
  value: string; // Export value stored in the field's /V
  label?: string; // Display label (defaults to `value`)
}
```

### TabStopDef (local to TextProperties and TextLayoutOptions)

See [tab fields](../reports/text.md).

```text
// Tab stop definition
interface TabStopDef {
  position: number; // Tab position (pt)
  alignment?: 'left' | 'center' | 'right' | 'decimal'; // Default left
  alignOn?: string; // First character to align for a decimal tab. Defaults to a period.
}
```

## Referenced contracts

* [PdfActionDef](actions.md)
* [ElementBase, Expression, HyperlinkDef](elements.md)
* [ParagraphDef](structure.md)
