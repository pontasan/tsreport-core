---
type: reference
title: "Page, band and data definitions"
description: "Define page and bands."
package_version: "1.0.1"
---

# Page, band and data definitions

Define page and bands. Detail sections repeat per row. Fields are declarations. Pass row values and parameters on the data object. In this version materialize parameter defaults in data.parameters before layout.

[Usage guide](../../layout/bands.md) · [Import rules](../lookup.md)

## Type-only exports

### ReportTemplate

```text
interface ReportTemplate {
  name?: string;
  page: PageSettings;
  columns?: ColumnSettings;
  styles?: StyleDef[];
  parameters?: ParameterDef[];
  fields?: FieldDef[];
  variables?: VariableDef[];
  groups?: GroupDef[];
  bands: BandSet;
  /** Custom formatters. Map of pattern name → format function */
  formatters?: Record<string, (value: unknown) => string>;
  /** Page break after the title band */
  titleNewPage?: boolean;
  /** Page break before the summary band */
  summaryNewPage?: boolean;
  /** Whether to draw pageHeader/pageFooter on the summary page when summaryNewPage is set (default: false) */
  summaryWithPageHeaderAndFooter?: boolean;
  /** Places the column footer right below the column content instead of at the bottom (default: false) */
  floatColumnFooter?: boolean;
}
```

### DataSource

```text
interface DataSource {
  rows: Record<string, unknown>[];
  parameters?: Record<string, unknown>;
  resources?: Record<string, Record<string, string>>;
}
```

### PageSettings

```text
interface PageSettings {
  /** Predefined size name: "A4", "B5", "Letter", etc. */
  size?: string;
  /** Custom width (pt) */
  width?: number;
  /** Custom height (pt) */
  height?: number;
  orientation?: 'portrait' | 'landscape';
  margins?: Margins;
  /** PDF page transparency blending color space and group flags. */
  transparencyGroup?: PageTransparencyGroupDef;
}
```

### PageTransparencyGroupDef

```text
interface PageTransparencyGroupDef {
  colorSpace?: PdfProcessColorSpaceDef;
  isolated?: boolean;
  knockout?: boolean;
}
```

### BandSet

```text
interface BandSet {
  background?: BandDef;
  title?: BandDef;
  pageHeader?: BandDef;
  columnHeader?: BandDef;
  details?: BandDef[];
  columnFooter?: BandDef;
  pageFooter?: BandDef;
  lastPageFooter?: BandDef;
  summary?: BandDef;
  noData?: BandDef;
}
```

### BandDef

```text
interface BandDef {
  /** Minimum band height (pt) */
  height: number;
  /** If true, this band starts on a new page after a page break */
  startNewPage?: boolean;
  /** Spacing before the band (pt) */
  spacingBefore?: number;
  /** Spacing after the band (pt) */
  spacingAfter?: number;
  splitType?: 'stretch' | 'prevent' | 'immediate';
  printWhenExpression?: Expression | null;
  elements?: ElementDef[];
}
```

### VariableDef

```text
interface VariableDef {
  name: string;
  expression: Expression;
  calculation: 'nothing' | 'count' | 'distinctCount' | 'sum' | 'average' | 'min' | 'max' | 'first';
  resetType?: 'report' | 'page' | 'column' | 'group' | 'none';
  resetGroup?: string;
  incrementCondition?: Expression;
  initialValue?: Expression;
}
```

### GroupDef

```text
interface GroupDef {
  name: string;
  expression: Expression;
  keepTogether?: boolean;
  /** Minimum remaining height required to start the group (pt) */
  minHeightToStartNewPage?: number;
  reprintHeaderOnEachPage?: boolean;
  resetPageNumber?: boolean;
  startNewPage?: boolean;
  startNewColumn?: boolean;
  footerPosition?: 'normal' | 'stackAtBottom' | 'forceAtBottom' | 'collateAtBottom';
  header?: BandDef;
  footer?: BandDef;
}
```

## Referenced definitions (no direct import)

### ColumnSettings

```text
interface ColumnSettings {
  count?: number;
  /** Column width (pt) */
  width?: number;
  /** Spacing between columns (pt) */
  spacing?: number;
  printOrder?: 'vertical' | 'horizontal';
}
```

### ParameterDef

```text
interface ParameterDef {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
  defaultValue?: unknown;
}
```

### FieldDef

```text
interface FieldDef {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
}
```

### Margins

```text
interface Margins {
  /** Top margin (pt) */
  top: number;
  /** Bottom margin (pt) */
  bottom: number;
  /** Left margin (pt) */
  left: number;
  /** Right margin (pt) */
  right: number;
}
```

## Referenced contracts

* [PdfProcessColorSpaceDef](colors.md)
* [ElementDef, Expression](elements.md)
* [StyleDef](text.md)
