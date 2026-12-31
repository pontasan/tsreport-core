---
type: reference
title: "Lay out tables and crosstabs directly"
description: "layoutTable, TableDef, TableLayoutContext, layoutCrosstab and CrosstabDef."
package_version: "1.4.0"
---

# Lay out tables and crosstabs directly

Each function returns one RenderGroup. Supply rows and a measurement context. Use TableElementDef or CrosstabElementDef in a template for pagination.

[`tsreport-core`](../lookup.md) · [Repeat table rows and merge cells](../../elements/table.md)

## Runtime exports

### layoutTable

Standalone cells accept strings. A direct `field.key` reads the detail row. Other expressions use `context.resolveExpression` when supplied. This resolver receives only the expression string. For callbacks and computed row values use a [template table](../../elements/table.md).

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
  columns: TableColumnDef[];
  headerRows?: TableRowDef[];
  detailRows?: TableRowDef[]; // Detail rows (rendered for each data row)
  footerRows?: TableRowDef[];
  border?: BorderDef; // Borders for the whole table
}
```

### TableColumnDef

```text
interface TableColumnDef {
  minWidth?: number;
  maxWidth?: number;
  width: number; // Column width (pt)
  style?: TableCellStyleDef; // Default cell style for the column
}
```

### TableRowDef

```text
interface TableRowDef {
  height: number; // Row height (pt)
  cells: TableCellDef[];
}
```

### TableCellDef

```text
interface TableCellDef extends TableCellStyleDef {
  text?: string;
  expression?: string; // Expression (for data binding)
  colSpan?: number;
  rowSpan?: number;
  elements?: unknown[]; // Child elements inside the cell (opaque to table-layout, handled via callbacks)
}
```

### TableCellStyleDef

```text
interface TableCellStyleDef {
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  rotation?: 0 | 90 | 180 | 270;
  backcolor?: string | null; // Omit to inherit the column background. Null disables it.
  forecolor?: string; // Foreground color
  fontId?: string;
  fontSize?: number; // Font size (pt)
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  lineSpacing?: LineSpacingDef;
  letterSpacing?: number; // Letter spacing (pt)
  tracking?: number; // AAT trak track value for font-provided size-dependent tracking
  wordSpacing?: number; // Word spacing (pt)
  firstLineIndent?: number; // First line indent (pt)
  leftIndent?: number; // Left indent (pt)
  rightIndent?: number; // Right indent (pt)
  wrap?: boolean; // Text wrapping (default: true)
  shrinkToFit?: boolean;
  minFontSize?: number; // Minimum font size when shrinking (pt)
  fitWidth?: boolean; // Fit to width
  outlineText?: boolean; // Outline the text
  padding?: number; // Padding (pt)
  border?: BorderDef; // Per-cell borders
  opacity?: number; // Opacity (0.0 to 1.0)
}
```

### TableLayoutContext

```text
interface TableLayoutContext {
  reuseMeasurements?: boolean; // Share measured runs between row sizing and final placement within this table.
  resolveExpression?: (expression: string) => string; // Callback that resolves text from row data
  measurer?: TextMeasurer; // Text measurer (for text wrapping; fallback when fontMap is not provided)
  fontMap?: Map<string, TextMeasurer>; // Font ID → text measurer map (per-cell font support)
  startDataRow?: number; // Page-break continuation: start index of data rows (0-based)
  maxHeight?: number; // Page-break continuation: maximum render height (pt). Rendering is cut off when exceeded
  renderCellElements?: (elements: unknown[], cellWidth: number, cellHeight: number) => RenderNode[]; // Renders child elements inside a cell (injected by the engine)
  measureCellElements?: (elements: unknown[], cellWidth: number) => number; // Measures the required height of child elements inside a cell (injected by the engine)
}
```

### CrosstabDef

```text
interface CrosstabDef {
  rowGroups: CrosstabGroupDef[]; // Row group definitions
  columnGroups: CrosstabGroupDef[]; // Column group definitions
  measures: CrosstabMeasureDef[]; // Measure (aggregate cell) definitions
  rowHeaderWidth?: number; // Row header width (pt, applied to each row group level)
  columnHeaderHeight?: number; // Column header height (pt, applied to each column group level)
  cellWidth?: number; // Data cell width (pt)
  cellHeight?: number; // Data cell height (pt)
  border?: CrosstabBorderDef; // Borders
  showSubtotals?: boolean;
  showGrandTotal?: boolean;
}
```

### CrosstabGroupDef

```text
interface CrosstabGroupDef {
  field: string; // Group expression (field name)
  headerFormat?: string; // Header text format
}
```

### CrosstabMeasureDef

```text
interface CrosstabMeasureDef {
  field: string; // Field name to aggregate
  calculation: 'sum' | 'count' | 'average' | 'min' | 'max'; // Aggregation method
  format?: string; // Display format
}
```

### CrosstabLayoutContext

```text
interface CrosstabLayoutContext {
  measurer?: TextMeasurer; // Text measurer (for text wrapping)
}
```

## Referenced definitions (no direct import)

### CrosstabBorderDef (local to CrosstabDef)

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

`layoutTable` takes final column widths. Use [flow layout](../../development/composition.md) for automatic column fitting with `minWidth` and `maxWidth`.
