---
type: reference
title: "Element union, callbacks and nested data"
description: "ElementDef, ElementBase, Expression, table cells, subreports and crosstabs."
package_version: "1.4.0"
---

# Element union, callbacks and nested data

Narrow by type. All elements require x, y, width and height in pt. Template cells use their local style shape. Read subreport return values from vars.

[`tsreport-core`](../lookup.md) · [Element placement, conditions and edits](../../layout/placement.md)

## Type-only exports

### ElementDef

```text
type ElementDef = FormFieldDef | StaticTextDef | TextFieldDef | LineDef | RectangleDef | EllipseDef | PathDef | ImageDef | FrameDef | SubreportDef | BreakDef | BarcodeDef | MathDef | SvgElementDef | TableElementDef | CrosstabElementDef;
```

### ElementBase

```text
// Properties common to all elements. All coordinates and dimensions are in pt.
interface ElementBase {
  pdfPaint?: PdfFormPaintDef; // Native user-space operations for this imported paint within a Form.
  id?: string; // Stable identifier used to locate and modify this element before layout.
  x: number; // X coordinate within the parent band/container (pt)
  y: number; // Y coordinate within the parent band/container (pt)
  width: number; // Width (pt)
  height: number; // Height (pt)
  style?: string;
  positionType?: 'float' | 'fixRelativeToTop' | 'fixRelativeToBottom';
  stretchType?: 'noStretch' | 'containerHeight' | 'containerBottom';
  printWhenExpression?: Expression | null;
  onBeforeRender?: OnBeforeRenderCallback; // Callback just before rendering. Return null to skip rendering, or an ElementDef to override attributes.
  isRemoveLineWhenBlank?: boolean;
  isPrintRepeatedValues?: boolean;
  isPrintWhenDetailOverflows?: boolean; // Reprints this element on each page/column the band overflows onto.
  mode?: 'opaque' | 'transparent';
  forecolor?: string;
  backcolor?: string; // Unset by default. 'transparent' is a mode, not a color.
  border?: BorderDef;
  padding?: Padding;
  blendMode?: BlendModeDef; // Blend mode used while drawing this element
  overprintFill?: boolean; // Nonstroking overprint flag used while drawing this element
  overprintStroke?: boolean; // Stroking overprint flag used while drawing this element
  overprintMode?: OverprintModeDef; // PDF overprint mode
  renderingIntent?: RenderingIntentDef; // PDF color rendering intent (ExtGState /RI).
  alphaIsShape?: boolean; // Interpret alpha constants and soft masks as shape values (PDF /AIS).
  textKnockout?: boolean; // Treat glyphs in a text object as a knockout unit (PDF /TK). Default true.
  optionalContent?: OptionalContentDef; // PDF optional content group (layer) for this element and its decoration.
  opacity?: number; // Element opacity (0.0-1.0), applied as a group when the element has children.
}
```

### SubreportDef

```text
interface SubreportDef extends ElementBase {
  /** Keep content inside the element and reject page breaks or excess height. */
  fixedBox?: boolean;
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
  PAGE_NUMBER: number; // Current page number (1-based)
  COLUMN_NUMBER: number; // Current column number (1-based)
  REPORT_COUNT: number; // Number of records processed
  TOTAL_PAGES: number; // Total page count (finalized with evaluationTime=report)
  RETURN_VALUE?: unknown; // Caller-supplied in evaluateExpression. Read child values through vars in report layout.
  format: (value: unknown, pattern: string) => string; // Built-in format function
  formatters: Record<string, (value: unknown) => string>; // Custom formatters (registered in the template)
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
  formula: Expression; // Expression yielding a formula string. Quote literals in the expression.
  mathFontFamily?: string;
  fontSize?: number; // Font size (pt)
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

`localPage` and `remotePage` targets are one-based. See [PDF destinations](actions.md#pdfdestinationdef) for the zero-based low-level form.

```text
interface HyperlinkDef {
  type: 'reference' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage'; // Link type
  target: Expression; // Link target (URL, anchor name, or page number expression)
  remoteDocument?: Expression; // Remote PDF file path (for remotePage/remoteAnchor)
}
```

### TableElementDef

`autoWidth` and its column limits require flow layout and a font map. See [table sizing](../../elements/table.md).

```text
interface TableElementDef extends ElementBase {
  autoWidth?: boolean; // Fit text columns to their content under the per-column min/max constraints.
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

### SubreportParamDef (local to SubreportDef)

```text
interface SubreportParamDef {
  name: string;
  expression: Expression;
}
```

### ReturnValueDef (local to SubreportDef)

```text
interface ReturnValueDef {
  name: string;
  subreportVariable: string;
  calculation: 'nothing' | 'count' | 'sum' | 'average' | 'min' | 'max' | 'first';
}
```

### TableColumnElementDef (local to TableElementDef)

```text
interface TableColumnElementDef {
  minWidth?: number;
  maxWidth?: number;
  width: number;
  style?: TableCellStyleDef;
}
```

### TableRowElementDef (local to TableElementDef)

```text
interface TableRowElementDef {
  height: number;
  cells: TableCellElementDef[];
}
```

### TableCellStyleDef (local to TableColumnElementDef)

This is the template cell shape. For standalone layout use [the exported TableCellStyleDef](../reports/tables.md).

```text
interface TableCellStyleDef {
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  rotation?: 0 | 90 | 180 | 270;
  backcolor?: string | null; // Omit to inherit the column background. Null disables it.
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

### TableCellElementDef (local to TableRowElementDef)

Detail [cell expressions](../../elements/table.md) use the item row. Header and footer cells use the enclosing row.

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
