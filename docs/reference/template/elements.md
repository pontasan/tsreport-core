---
type: reference
title: "Element union, callbacks and nested data"
description: "Select by the type discriminator."
package_version: "1.0.3"
---

# Element union, callbacks and nested data

Select by the type discriminator. All element variants inherit the ElementBase box. Consult the linked definitions for text, forms and graphics. Nested table cells have their own style shape. Read subreport return values from vars. RETURN_VALUE is never populated.

[Usage guide](../../layout/placement.md) · [Import rules](../lookup.md)

## Type-only exports

### ElementDef

```text
type ElementDef = FormFieldDef | StaticTextDef | TextFieldDef | LineDef | RectangleDef | EllipseDef | PathDef | ImageDef | FrameDef | SubreportDef | BreakDef | BarcodeDef | MathDef | SvgElementDef | TableElementDef | CrosstabElementDef;
```

### ElementBase

```text
// Properties common to all elements. All coordinates and dimensions are in pt.
interface ElementBase {
  /** Native user-space operations for this imported paint within a Form. */
  pdfPaint?: PdfFormPaintDef;
  /** Stable identifier used to locate and modify this element before layout. */
  id?: string;
  /** X coordinate within the parent band/container (pt) */
  x: number;
  /** Y coordinate within the parent band/container (pt) */
  y: number;
  /** Width (pt) */
  width: number;
  /** Height (pt) */
  height: number;
  style?: string;
  positionType?: 'float' | 'fixRelativeToTop' | 'fixRelativeToBottom';
  stretchType?: 'noStretch' | 'containerHeight' | 'containerBottom';
  printWhenExpression?: Expression | null;
  /** Callback just before rendering. Return null to skip rendering, or an ElementDef to override attributes. */
  onBeforeRender?: OnBeforeRenderCallback;
  isRemoveLineWhenBlank?: boolean;
  isPrintRepeatedValues?: boolean;
  /** Reprints this element on each page/column the band overflows onto. */
  isPrintWhenDetailOverflows?: boolean;
  mode?: 'opaque' | 'transparent';
  forecolor?: string;
  backcolor?: string;
  border?: BorderDef;
  padding?: Padding;
  /** Blend mode used while drawing this element */
  blendMode?: BlendModeDef;
  /** Nonstroking overprint flag used while drawing this element */
  overprintFill?: boolean;
  /** Stroking overprint flag used while drawing this element */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintModeDef;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntentDef;
  /** Interpret alpha constants and soft masks as shape values (PDF /AIS). */
  alphaIsShape?: boolean;
  /** Treat glyphs in a text object as a knockout unit (PDF /TK). Default true. */
  textKnockout?: boolean;
  /** PDF optional content group (layer) for this element and its decoration. */
  optionalContent?: OptionalContentDef;
  /** Element opacity (0.0-1.0), applied as a group when the element has children. */
  opacity?: number;
}
```

### SubreportDef

```text
interface SubreportDef extends ElementBase {
  type: 'subreport';
  templateExpression: Expression;
  dataSourceExpression?: Expression;
  parameters?: SubreportParamDef[];
  /** Expression yielding an object whose entries are merged into the child parameters (individual `parameters` win). */
  parametersMapExpression?: Expression;
  returnValues?: ReturnValueDef[];
  /** Caches the resolved child template per template name within the parent report run. */
  usingCache?: boolean;
  /** Consumes the remaining space of the page/column after the subreport content. */
  runToBottom?: boolean;
}
```

### BreakDef

```text
interface BreakDef extends ElementBase {
  type: 'break';
  breakType: 'page' | 'column';
}
```

### BarcodeDef

```text
interface BarcodeDef extends ElementBase {
  type: 'barcode';
  barcodeType: string;
  expression: Expression;
  showText?: boolean;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
}
```

### Expression

```text
type Expression = string | ExpressionCallback;
```

### ExpressionCallback

```text
// Expression callback. Writes expression logic directly as a TypeScript function.
type ExpressionCallback = (field: Record<string, unknown>, vars: Record<string, unknown>, param: Record<string, unknown>, report: ReportContext) => unknown;
```

### ReportContext

```text
// Report execution context. Passed as the 4th argument to expression callbacks.
interface ReportContext {
  /** Current page number (1-based) */
  PAGE_NUMBER: number;
  /** Current column number (1-based) */
  COLUMN_NUMBER: number;
  /** Number of records processed */
  REPORT_COUNT: number;
  /** Total page count (finalized with evaluationTime=report) */
  TOTAL_PAGES: number;
  /** Subreport return value */
  RETURN_VALUE?: unknown;
  /** Built-in format function */
  format: (value: unknown, pattern: string) => string;
  /** Custom formatters (registered in the template) */
  formatters: Record<string, (value: unknown) => string>;
}
```

### OnBeforeRenderCallback

```text
type OnBeforeRenderCallback = (elem: ElementDef, field: Record<string, unknown>, vars: Record<string, unknown>, param: Record<string, unknown>, report: ReportContext) => ElementDef | null;
```

### MathDef

```text
interface MathDef extends ElementBase {
  type: 'math';
  /** LaTeX expression string, or an expression that resolves it dynamically. */
  formula: Expression;
  mathFontFamily?: string;
  /** Font size (pt) */
  fontSize?: number;
  color?: string;
}
```

### SvgElementDef

```text
interface SvgElementDef extends ElementBase {
  type: 'svg';
  svgContent: Expression;
}
```

### HyperlinkDef

```text
interface HyperlinkDef {
  /** Link type */
  type: 'reference' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage';
  /** Link target (URL, anchor name, or page number expression) */
  target: Expression;
  /** Remote PDF file path (for remotePage/remoteAnchor) */
  remoteDocument?: Expression;
}
```

### TableElementDef

```text
interface TableElementDef extends ElementBase {
  /** Fit text columns to their content under the per-column min/max constraints. */
  autoWidth?: boolean;
  type: 'table';
  columns: TableColumnElementDef[];
  headerRows?: TableRowElementDef[];
  detailRows?: TableRowElementDef[];
  footerRows?: TableRowElementDef[];
  dataSourceExpression?: Expression;
}
```

### CrosstabElementDef

```text
interface CrosstabElementDef extends ElementBase {
  type: 'crosstab';
  rowGroups: {
      field: string;
      headerFormat?: string;
  }[];
  columnGroups: {
      field: string;
      headerFormat?: string;
  }[];
  measures: {
      field: string;
      calculation: 'sum' | 'count' | 'average' | 'min' | 'max';
      format?: string;
  }[];
  rowHeaderWidth?: number;
  columnHeaderHeight?: number;
  cellWidth?: number;
  cellHeight?: number;
  border?: {
      color?: string;
      width?: number;
  };
  showSubtotals?: boolean;
  showGrandTotal?: boolean;
  dataSourceExpression?: Expression;
}
```

## Referenced definitions (no direct import)

### SubreportParamDef

```text
interface SubreportParamDef {
  name: string;
  expression: Expression;
}
```

### ReturnValueDef

```text
interface ReturnValueDef {
  name: string;
  subreportVariable: string;
  calculation: 'nothing' | 'count' | 'sum' | 'average' | 'min' | 'max' | 'first';
}
```

### TableColumnElementDef

```text
interface TableColumnElementDef {
  minWidth?: number;
  maxWidth?: number;
  width: number;
  style?: TableCellStyleDef;
}
```

### TableRowElementDef

```text
interface TableRowElementDef {
  height: number;
  cells: TableCellElementDef[];
}
```

### TableCellStyleDef (local shape)

This is the template cell shape. For standalone layout use [the exported TableCellStyleDef](../reports/tables.md).

```text
interface TableCellStyleDef {
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  rotation?: 0 | 90 | 180 | 270;
  backcolor?: string;
  forecolor?: string;
  fontId?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  lineSpacing?: LineSpacingDef;
  letterSpacing?: number;
  wordSpacing?: number;
  firstLineIndent?: number;
  leftIndent?: number;
  rightIndent?: number;
  wrap?: boolean;
  shrinkToFit?: boolean;
  minFontSize?: number;
  fitWidth?: boolean;
  outlineText?: boolean;
  padding?: number;
  border?: BorderDef;
  opacity?: number;
}
```

### TableCellElementDef

```text
interface TableCellElementDef extends TableCellStyleDef {
  text?: string;
  expression?: Expression;
  colSpan?: number;
  rowSpan?: number;
  elements?: ElementDef[];
}
```

## Referenced contracts

* [BlendModeDef, OverprintModeDef, RenderingIntentDef](device.md)
* [EllipseDef, FrameDef, ImageDef, LineDef, PathDef, RectangleDef](graphics.md)
* [OptionalContentDef](layers.md)
* [PdfFormPaintDef](structure.md)
* [BorderDef, FormFieldDef, LineSpacingDef, Padding, StaticTextDef, TextFieldDef](text.md)
