---
type: reference
title: "Page, band and data definitions"
description: "ReportTemplate, DataSource, PageSettings, BandDef, groups and variables."
package_version: "1.4.0"
---

# Page, band and data definitions

Supply page and bands on the template and rows on the data object. Repeat details per row. Omitted parameters use defaultValue. Field definitions do not coerce values.

[`tsreport-core`](../lookup.md) · [Pages, columns and band order](../../layout/bands.md)

See [flow layout](../../development/enable.md) for root settings and [paragraph composition](../../development/paragraphs.md) for text settings.

## Type-only exports

### ReportTemplate

```text
interface ReportTemplate {
  layoutMode?: 'flow'; // Opt into live, parent-paginated subreports and paragraph bands for this report tree.
  /** Resolve {{pages}} and {{page:anchor}} in flow paragraphs to a fixed point. */
  reflow?: {
    maxPasses?: number;
  };
  name?: string;
  page: PageSettings;
  columns?: ColumnSettings;
  styles?: StyleDef[];
  parameters?: ParameterDef[];
  fields?: FieldDef[];
  variables?: VariableDef[];
  groups?: GroupDef[];
  bands: BandSet;
  formatters?: Record<string, (value: unknown) => string>; // Custom formatters. Map of pattern name → format function
  titleNewPage?: boolean; // Page break after the title band
  summaryNewPage?: boolean; // Page break before the summary band
  summaryWithPageHeaderAndFooter?: boolean; // Whether to draw pageHeader/pageFooter on the summary page when summaryNewPage is set (default: false)
  floatColumnFooter?: boolean; // Places the column footer right below the column content instead of at the bottom (default: false)
}
```

For separate ruby readings in rich text, pair each base and reading inside one ruby element, for example `<ruby><rb>東</rb><rt>とう</rt><rb>京</rb><rt>きょう</rt></ruby>`. A line can break between pairs. For a horizontal side float, supply a polygon in figure-local points. Keep at least three vertices within its bounding rectangle. Text clears the outermost contour edge across the line height. For footnotes spanning pages, set `footnote.paragraph` and supply one measured text element. Its orphan and widow limits apply independently of the main paragraph. Nested notes and floats inside these notes are unsupported.

### ParagraphDef

```text
interface ParagraphDef {
  orphans?: number;
  widows?: number;
  japanese?: boolean;
  hangingPunctuation?: boolean;
  float?: {
    side: 'left' | 'right';
    gap?: number;
    contour?: { x: number; y: number }[];
    element: ImageDef | SvgElementDef | RectangleDef;
  };
  footnote?: BandDef;
}
```

### DataSource

For report images pass `createReport(template, data, { resources: { images } })`. The engine resolves image IDs from the options, not from `data.resources`.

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
  size?: string; // Predefined size name: "A4", "B5", "Letter", etc.
  width?: number; // Custom width (pt)
  height?: number; // Custom height (pt)
  orientation?: 'portrait' | 'landscape';
  margins?: Margins;
  transparencyGroup?: PageTransparencyGroupDef; // PDF page transparency blending color space and group flags.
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
  paragraph?: ParagraphDef; // Paragraph settings inherited by text elements in this band.
  keepWithNext?: boolean; // Keep this band and the next detail band in the same column when they fit.
  height: number; // Minimum band height (pt)
  startNewPage?: boolean; // If true, this band starts on a new page after a page break
  spacingBefore?: number; // Spacing before the band (pt)
  spacingAfter?: number; // Spacing after the band (pt)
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
  minHeightToStartNewPage?: number; // Minimum remaining height required to start the group (pt)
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

### ColumnSettings (local to ReportTemplate)

```text
interface ColumnSettings {
  count?: number;
  width?: number; // Column width (pt)
  spacing?: number; // Spacing between columns (pt)
  printOrder?: 'vertical' | 'horizontal';
}
```

### ParameterDef (local to ReportTemplate)

```text
interface ParameterDef {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
  defaultValue?: unknown;
}
```

### FieldDef (local to ReportTemplate)

```text
interface FieldDef {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
}
```

### Margins (local to PageSettings)

```text
interface Margins {
  top: number; // Top margin (pt)
  bottom: number; // Bottom margin (pt)
  left: number; // Left margin (pt)
  right: number; // Right margin (pt)
}
```

### PdfFormPaintDef (local to ElementBase)

```text
// PDF Form XObject dictionary entries that must survive import and re-output.
type PdfFormPaintDef = Array<{
  operator: string;
  operands: PdfRawValueDef[];
}>;
```

### PdfSourceImageDef (local to ImageDef)

```text
// Native ICC JPEG or JPEG 2000 with a separately sampled mask.
interface PdfSourceImageDef {
  data: Uint8Array;
  filter: 'DCTDecode' | 'JPXDecode';
  width: number;
  height: number;
  bitsPerComponent: number;
  colorSpace: PdfRawValueDef;
  softMask?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  previewDigest: string;
}
```

### PdfFormScopeDef (local to PdfFormXObjectDef)

```text
interface PdfFormScopeDef {
  initialMatrix?: [number, number, number, number, number, number];
  resources: Record<string, PdfRawValueDef>;
  objects: Record<string, PdfRawValueDef>;
  images: Record<string, string>;
  tail: PdfFormPaintDef;
  count: number;
  digest: string;
}
```

## Referenced contracts

* [PdfRawValueDef](actions.md)
* [PdfProcessColorSpaceDef](colors.md)
* [ElementDef, Expression, SvgElementDef](elements.md)
* [ImageDef, RectangleDef](graphics.md)
* [StyleDef](text.md)
