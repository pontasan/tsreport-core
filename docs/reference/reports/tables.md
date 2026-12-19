---
type: reference
title: "Lay out tables and crosstabs directly"
description: "Both functions return RenderGroup."
package_version: "1.0.3"
---

# Lay out tables and crosstabs directly

Both functions return RenderGroup. Pass row objects and a measurement context. Use the report elements when the engine should paginate the result. TableDef and TableElementDef have distinct cell contracts.

[Usage guide](../../elements/table.md) · [Import rules](../lookup.md)

## Runtime exports

### layoutTable

```text
// Generates a RenderGroup from a table definition
function layoutTable(table: TableDef, x: number, y: number, width: number, rows?: Record<string, unknown>[], context?: TableLayoutContext): RenderGroup;
```

### layoutCrosstab

```text
// Generates a RenderGroup from a crosstab definition and data
function layoutCrosstab(def: CrosstabDef, x: number, y: number, rows: Record<string, unknown>[], context?: CrosstabLayoutContext): RenderGroup;
```

## Type-only exports

### TableDef

```text
interface TableDef {
  /** Column definitions (list of widths) */
  columns: TableColumnDef[];
  /** Header rows */
  headerRows?: TableRowDef[];
  /** Detail rows (rendered for each data row) */
  detailRows?: TableRowDef[];
  /** Footer rows */
  footerRows?: TableRowDef[];
  /** Borders for the whole table */
  border?: BorderDef;
}
```

### TableColumnDef

```text
interface TableColumnDef {
  minWidth?: number;
  maxWidth?: number;
  /** Column width (pt) */
  width: number;
  /** Default cell style for the column */
  style?: TableCellStyleDef;
}
```

### TableRowDef

```text
interface TableRowDef {
  /** Row height (pt) */
  height: number;
  cells: TableCellDef[];
}
```

### TableCellDef

```text
interface TableCellDef extends TableCellStyleDef {
  /** Cell content text */
  text?: string;
  /** Expression (for data binding) */
  expression?: string;
  /** Number of columns to merge */
  colSpan?: number;
  /** Number of rows to merge */
  rowSpan?: number;
  /** Child elements inside the cell (opaque to table-layout, handled via callbacks) */
  elements?: unknown[];
}
```

### TableCellStyleDef

```text
interface TableCellStyleDef {
  /** Horizontal alignment */
  hAlign?: 'left' | 'center' | 'right';
  /** Vertical alignment */
  vAlign?: 'top' | 'middle' | 'bottom';
  /** Rotation */
  rotation?: 0 | 90 | 180 | 270;
  /** Background color */
  backcolor?: string;
  /** Foreground color */
  forecolor?: string;
  /** Font ID */
  fontId?: string;
  /** Font size (pt) */
  fontSize?: number;
  /** Bold */
  bold?: boolean;
  /** Italic */
  italic?: boolean;
  /** Underline */
  underline?: boolean;
  /** Strikethrough */
  strikethrough?: boolean;
  /** Line spacing settings */
  lineSpacing?: LineSpacingDef;
  /** Letter spacing (pt) */
  letterSpacing?: number;
  /** AAT trak track value for font-provided size-dependent tracking */
  tracking?: number;
  /** Word spacing (pt) */
  wordSpacing?: number;
  /** First line indent (pt) */
  firstLineIndent?: number;
  /** Left indent (pt) */
  leftIndent?: number;
  /** Right indent (pt) */
  rightIndent?: number;
  /** Text wrapping (default: true) */
  wrap?: boolean;
  /** Shrink to fit */
  shrinkToFit?: boolean;
  /** Minimum font size when shrinking (pt) */
  minFontSize?: number;
  /** Fit to width */
  fitWidth?: boolean;
  /** Outline the text */
  outlineText?: boolean;
  /** Padding (pt) */
  padding?: number;
  /** Per-cell borders */
  border?: BorderDef;
  /** Opacity (0.0 to 1.0) */
  opacity?: number;
}
```

### TableLayoutContext

```text
interface TableLayoutContext {
  /** Share measured runs between row sizing and final placement within this table. */
  reuseMeasurements?: boolean;
  /** Callback that resolves text from row data */
  resolveExpression?: (expression: string) => string;
  /** Text measurer (for text wrapping; fallback when fontMap is not provided) */
  measurer?: TextMeasurer;
  /** Font ID → text measurer map (per-cell font support) */
  fontMap?: Map<string, TextMeasurer>;
  /** Page-break continuation: start index of data rows (0-based) */
  startDataRow?: number;
  /** Page-break continuation: maximum render height (pt). Rendering is cut off when exceeded */
  maxHeight?: number;
  /** Renders child elements inside a cell (injected by the engine) */
  renderCellElements?: (elements: unknown[], cellWidth: number, cellHeight: number) => RenderNode[];
  /** Measures the required height of child elements inside a cell (injected by the engine) */
  measureCellElements?: (elements: unknown[], cellWidth: number) => number;
}
```

### CrosstabDef

```text
interface CrosstabDef {
  /** Row group definitions */
  rowGroups: CrosstabGroupDef[];
  /** Column group definitions */
  columnGroups: CrosstabGroupDef[];
  /** Measure (aggregate cell) definitions */
  measures: CrosstabMeasureDef[];
  /** Row header width (pt, applied to each row group level) */
  rowHeaderWidth?: number;
  /** Column header height (pt, applied to each column group level) */
  columnHeaderHeight?: number;
  /** Data cell width (pt) */
  cellWidth?: number;
  /** Data cell height (pt) */
  cellHeight?: number;
  /** Borders */
  border?: CrosstabBorderDef;
  /** Show subtotals */
  showSubtotals?: boolean;
  /** Show grand total */
  showGrandTotal?: boolean;
}
```

### CrosstabGroupDef

```text
interface CrosstabGroupDef {
  /** Group expression (field name) */
  field: string;
  /** Header text format */
  headerFormat?: string;
}
```

### CrosstabMeasureDef

```text
interface CrosstabMeasureDef {
  /** Field name to aggregate */
  field: string;
  /** Aggregation method */
  calculation: 'sum' | 'count' | 'average' | 'min' | 'max';
  /** Display format */
  format?: string;
}
```

### CrosstabLayoutContext

```text
interface CrosstabLayoutContext {
  /** Text measurer (for text wrapping) */
  measurer?: TextMeasurer;
}
```

## Referenced definitions (no direct import)

### CrosstabBorderDef

```text
interface CrosstabBorderDef {
  color?: string;
  width?: number;
}
```

## Referenced contracts

* [TextMeasurer](../fonts/metrics.md)
* [RenderGroup, RenderNode](../render/tree.md)
* [BorderDef, LineSpacingDef](../template/text.md)
