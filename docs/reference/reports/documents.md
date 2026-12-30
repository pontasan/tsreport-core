---
type: reference
title: "Editable reports and template JSON"
description: "Public contracts for editable reports and template json."
package_version: "1.3.0"
---

# Editable reports and template JSON

[`tsreport-core`](../lookup.md) · [Workflow](../../layout/publication.md)

Keep the editable `ReportDocument` for saving. Compile it only when a rendering template is needed. `reportModel` exposes model, path and table members as a namespace. Import `ReportDocument` directly. Refer to nested model types as `reportModel.Band`, `reportModel.PageSettings` or `reportModel.TemplateElement`. The binary-aware JSON functions and the report file reader have different responsibilities. See [report input](create.md).

## Runtime exports

### compileReportDocument

```text
function compileReportDocument(template: ReportDocument): ReportTemplate;
```

### convertShapeStroke

```text
function convertShapeStroke(el: TemplateElement): string | null;
```

### decodeTemplateValue

```text
function decodeTemplateValue(_key: string, child: unknown): unknown;
```

### encodeTemplateValue

```text
function encodeTemplateValue(_key: string, child: unknown): unknown;
```

### isOutputBand

```text
function isOutputBand<T extends {
  enabled?: unknown;
  type?: unknown;
}>(band: T): band is T & {
  type: Exclude<T['type'], 'draft'>;
};
```

### isReportInput

```text
function isReportInput(value: unknown): boolean;
```

### openReportDocument

```text
function openReportDocument(json: string): ReportDocument;
```

### parseTemplateJson

```text
function parseTemplateJson(text: string): unknown;
```

### readReportTemplate

```text
function readReportTemplate(json: string): ReportTemplate;
```

### reportModel

Use namespace-qualified names in code. The [model contracts](#model-members) below use local names.

```ts
import { reportModel } from 'tsreport-core'
type EditableBand = reportModel.Band
```

### resolveReportTemplate

```text
function resolveReportTemplate(source: unknown): ReportTemplate;
```

### saveReportDocument

```text
function saveReportDocument(document: ReportDocument, space?: number): string;
```

### stringifyTemplateJson

```text
function stringifyTemplateJson(value: unknown, space?: number): string;
```

## Type-only exports

### ReportDocument

```text
type ReportDocument = {
  reportVersion?: 1;
  underlay?: ReportUnderlay;
  name: string;
  layoutMode?: 'flow';
  reflow?: {
    maxPasses?: number;
  };
  pageSettings: PageSettings;
  bands: Band[];
  groups: ReportGroup[];
  titleNewPage: boolean;
  summaryNewPage: boolean;
  summaryWithPageHeaderAndFooter: boolean;
  /** Opaque authoring metadata. Never used to locate print data. */
  testDataPath: string;
};
```

## Model members

All entries below belong to `reportModel`. For example, call `reportModel.createDefaultTemplate(name)` and type a child as `reportModel.TemplateElement`. Shared render and template types in these signatures come from the package entry.

#### Bands, elements and defaults

```text
const DEFAULT_FONT_ID = "builtin:NotoSansJP";
const MATH_FONT_ID = "builtin:STIXTwoMath";
type TabStopDef = NonNullable<StaticTextDef['tabStops']>[number];
type BandType = 'background' | 'draft' | 'title' | 'pageHeader' | 'columnHeader' | 'groupHeader' | 'detail' | 'groupFooter' | 'columnFooter' | 'pageFooter' | 'lastPageFooter' | 'summary' | 'noData';
type ElementKind = 'staticText' | 'formField' | 'textField' | 'line' | 'rectangle' | 'ellipse' | 'path' | 'image' | 'svg' | 'frame' | 'table' | 'tableColumnFrame' | 'tableColumn' | 'tableRowFrame' | 'tableRow' | 'tableCell' | 'crosstab' | 'subreport' | 'barcode' | 'math' | 'break';
type HAlign = 'left' | 'center' | 'right' | 'justified';
type VAlign = 'top' | 'middle' | 'bottom';
type PdfTextMode = 'embedded' | 'outline' | 'system';
type BorderSide = {
  width: number;
  color: string;
  style: 'solid' | 'dashed' | 'dotted';
};
type Border = {
  top: BorderSide | null;
  bottom: BorderSide | null;
  left: BorderSide | null;
  right: BorderSide | null;
};
type Padding = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};
type ElementStyle = {
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  forecolor: string;
  backcolor: string;
  mode: 'transparent' | 'opaque';
  hAlign: HAlign;
  vAlign: VAlign;
  rotation: 0 | 90 | 180 | 270;
  border: Border;
  padding: Padding;
  opacity: number;
};
type TableCellStyle = {
  backcolorMode?: 'inherit' | 'none' | 'solid';
  hAlign: 'left' | 'center' | 'right';
  vAlign: 'top' | 'middle' | 'bottom';
  rotation: 0 | 90 | 180 | 270;
  backcolor: string;
  forecolor: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  lineSpacingType: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum';
  lineSpacingValue: number;
  letterSpacing: number;
  wordSpacing: number;
  firstLineIndent: number;
  leftIndent: number;
  rightIndent: number;
  wrap: boolean;
  shrinkToFit: boolean;
  minFontSize: number;
  fitWidth: boolean;
  outlineText: boolean;
  padding: number;
  border: Border;
  opacity: number;
};
type TableColumn = {
  width: number;
  minWidth?: number;
  maxWidth?: number;
  style: TableCellStyle;
};
type TableCell = {
  expression: string;
  colSpan: number;
  rowSpan: number;
  style: TableCellStyle;
  children: TemplateElement[];
};
type TableRow = {
  height: number;
  cells: TableCell[];
};
type CrosstabGroup = {
  field: string;
};
type CrosstabMeasure = {
  field: string;
  calculation: 'sum' | 'count' | 'average' | 'min' | 'max';
  format: string;
};
/**
* PDF painting properties that have no editable control in the design UI.
* They remain structured core semantics so import, editing, preview, and
* re-output all use the same renderer without flattening the PDF artwork.
*/
type ImportedPdfRenderState = {
  /** Unit-square placement relative to an editable image's visible box. */
  imagePlacement?: [number, number, number, number, number, number];
  common: {
    pdfPaint?: ElementDef['pdfPaint'];
    blendMode?: ElementDef['blendMode'];
    overprintFill?: boolean;
    overprintStroke?: boolean;
    overprintMode?: ElementDef['overprintMode'];
    renderingIntent?: ElementDef['renderingIntent'];
    alphaIsShape?: boolean;
    textKnockout?: boolean;
    optionalContent?: ElementDef['optionalContent'];
  };
  text?: {
    baselineOffset?: number;
  };
  path?: {
    affineTransform?: [number, number, number, number, number, number];
    pdfSourceVector?: PdfSourceVectorDef;
    fillRule?: 'nonzero' | 'evenodd';
    strokeMiterLimit?: number;
    strokeDashoffset?: number;
  };
  image?: {
    pdfCmykJpeg?: ImageDef['pdfCmykJpeg'];
    pdfSourceImage?: ImageDef['pdfSourceImage'];
    affineTransform?: [number, number, number, number, number, number];
    interpolate?: boolean;
    alternates?: ImageDef['alternates'];
    opi?: ImageDef['opi'];
    measure?: ImageDef['measure'];
    pointData?: ImageDef['pointData'];
  };
  frame?: {
    clip?: boolean;
    rotation?: number;
    rotationOriginX?: number;
    rotationOriginY?: number;
    affineTransform?: [number, number, number, number, number, number];
    pdfForm?: FrameDef['pdfForm'];
    transparencyGroup?: boolean;
    isolated?: boolean;
    knockout?: boolean;
    softMask?: FrameDef['softMask'];
    deviceParams?: FrameDef['deviceParams'];
  };
};
type DocumentGradient = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  r: number;
  stops: {
    offset: number;
    color: string;
    opacity?: number;
  }[];
  /** Exact imported PDF function/placement metadata; cleared by gradient edits. */
  pdfShading?: PdfAxialRadialShadingDef;
};
type TemplateElement = {
  id: string;
  kind: ElementKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  expression: string;
  style: ElementStyle;
  styleName: string;
  positionType: 'float' | 'fixRelativeToTop' | 'fixRelativeToBottom';
  stretchType: 'noStretch' | 'containerHeight' | 'containerBottom';
  printWhenExpression: string;
  isRemoveLineWhenBlank: boolean;
  isPrintRepeatedValues: boolean;
  markup: 'none' | 'styled' | 'html';
  direction: 'ltr' | 'rtl' | 'auto';
  writingMode: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';
  lineSpacingType: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum';
  lineSpacingValue: number;
  letterSpacing: number;
  wordSpacing: number;
  horizontalScale: number;
  firstLineIndent: number;
  leftIndent: number;
  rightIndent: number;
  tabStops: TabStopDef[];
  tabStopWidth: number;
  paragraph: ParagraphDef | null;
  wrap: boolean;
  shrinkToFit: boolean;
  minFontSize: number;
  fitWidth: boolean;
  anchorName: string;
  bookmarkLevel: number;
  hyperlinkType: '' | 'reference' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage';
  hyperlinkTarget: string;
  hyperlinkRemoteDocument: string;
  outlineText: boolean;
  pdfTextMode: PdfTextMode;
  pattern: string;
  blankWhenNull: boolean;
  stretchWithOverflow: boolean;
  evaluationTime: 'now' | 'band' | 'column' | 'page' | 'group' | 'report' | 'auto';
  evaluationGroup: string;
  textTruncate: 'none' | 'truncate' | 'ellipsisChar' | 'ellipsisWord';
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  lineColor: string;
  radius: number;
  topLeftRadius: number;
  topRightRadius: number;
  bottomRightRadius: number;
  bottomLeftRadius: number;
  fill: string;
  shapeFillType: 'none' | 'solid' | 'linear' | 'radial' | 'special';
  shapeComplexFill: PdfSpecialColorDef | null;
  shapeFillColor: string;
  shapeGradient: DocumentGradient;
  stroke: string;
  strokeWidth: number;
  pathSubpaths: PathSubpath[];
  pathFillType: 'none' | 'solid' | 'linear' | 'radial' | 'mesh' | 'pattern' | 'special';
  /** Opaque complex fill preserved from PDF import (mesh gradient / tiling pattern; not editable in the UI) */
  pathComplexFill: MeshGradientDef | TilingPatternDef | FunctionShadingDef | PdfSpecialColorDef | null;
  pathFillColor: string;
  pathFillOpacity: number;
  pathGradient: DocumentGradient;
  pathStrokeOpacity: number;
  pathStrokeDash: number[];
  pathStrokeCap: 'butt' | 'round' | 'square';
  pathStrokeJoin: 'miter' | 'round' | 'bevel';
  source: string;
  sourceExpression: string;
  sourceRect: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null;
  scaleMode: 'clip' | 'fillFrame' | 'retainShape' | 'cover' | 'realSize';
  imageHAlign: 'left' | 'center' | 'right';
  imageVAlign: 'top' | 'middle' | 'bottom';
  onError: 'error' | 'blank' | 'icon';
  lazy: boolean;
  lockAspectRatio: boolean;
  svgContent: string;
  barcodeType: string;
  showText: boolean;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
  formula: string;
  mathFontFamily: string;
  mathFontSize: number;
  mathColor: string;
  formFieldType: 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature';
  formFieldName: string;
  formFieldValue: string;
  formFieldChecked: string;
  formFieldExportValue: string;
  formFieldOptions: {
    value: string;
    label: string;
  }[];
  formFieldEditable: boolean;
  formFieldMultiSelect: boolean;
  formFieldCaption: string;
  formFieldAction: string;
  formFieldMultiline: boolean;
  formFieldReadOnly: boolean;
  formFieldRequired: boolean;
  formFieldMaxLength: number;
  formFieldBorderColor: string;
  formFieldBackgroundColor: string;
  breakType: 'page' | 'column';
  frameClipPathD: string;
  frameClipPathRule: 'nonzero' | 'evenodd';
  importedPdfRenderState: ImportedPdfRenderState | null;
  /** Imported PDF vector geometry is immutable until explicitly unlocked. */
  pdfSourceLocked: boolean;
  templateExpression: string;
  dataSourceExpression: string;
  tableAutoWidth: boolean;
  tableColumns: TableColumn[];
  tableSection: TableSectionKey | '';
  tableCellStyle: TableCellStyle;
  colSpan: number;
  rowSpan: number;
  crosstabRowGroups: CrosstabGroup[];
  crosstabColumnGroups: CrosstabGroup[];
  crosstabMeasures: CrosstabMeasure[];
  rowHeaderWidth: number;
  columnHeaderHeight: number;
  cellWidth: number;
  cellHeight: number;
  crosstabBorderColor: string;
  crosstabBorderWidth: number;
  showSubtotals: boolean;
  showGrandTotal: boolean;
  crosstabDataSourceExpression: string;
  fitParentHorizontal: boolean;
  fitParentVertical: boolean;
  children: TemplateElement[];
};
type Band = {
  /** Band identifier. Since multiple bands of the same type can exist, uniquely identify by id rather than type */
  id: string;
  type: BandType;
  /** groupHeader/groupFooter only: the name of the group it belongs to (reference to ReportGroup.name) */
  groupName?: string;
  height: number;
  startNewPage: boolean;
  splitType: 'Stretch' | 'Prevent' | 'Immediate';
  keepWithNext?: boolean;
  paragraph?: ParagraphDef;
  elements: TemplateElement[];
  printWhenExpression: string;
  enabled: boolean;
};
function insertBandInOrder(bands: Band[], band: Band): Band[];
type ReportGroup = {
  name: string;
  expression: string;
  startNewPage: boolean;
  startNewColumn: boolean;
  reprintHeaderOnEachPage: boolean;
  resetPageNumber: boolean;
  keepTogether: boolean;
  minHeightToStartNewPage: number;
  footerPosition: 'normal' | 'stackAtBottom' | 'forceAtBottom' | 'collateAtBottom';
};
type PageSettings = {
  size: string;
  width: number;
  height: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  orientation: 'portrait' | 'landscape';
  columnCount: number;
  columnWidth: number;
  columnSpacing: number;
  columnPrintOrder: 'vertical' | 'horizontal';
  transparencyGroup?: PageTransparencyGroupDef;
};
/** Immutable authoring image. Positions and dimensions use paper coordinates in points. */
interface DesignUnderlay<Image> {
  name: string;
  page?: number;
  image: Image;
  ratio: number;
  lockedRatio: boolean;
  visible: boolean;
  opacity: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
function validUnderlayGeometry(u: DesignUnderlay<unknown>): boolean;
type ReportUnderlay = DesignUnderlay<Uint8Array<ArrayBuffer>>;
/** Editable source. Only output bands enter the layout engine. */
type ReportDocument = {
  reportVersion?: 1;
  underlay?: ReportUnderlay;
  name: string;
  layoutMode?: 'flow';
  reflow?: {
    maxPasses?: number;
  };
  pageSettings: PageSettings;
  bands: Band[];
  groups: ReportGroup[];
  titleNewPage: boolean;
  summaryNewPage: boolean;
  summaryWithPageHeaderAndFooter: boolean;
  /** Opaque authoring metadata. Never used to locate print data. */
  testDataPath: string;
};
/** Subreports and layout references never inherit the source paper. */
function withoutReportUnderlay(document: ReportDocument): ReportDocument;
type TableSectionKey = 'header' | 'detail' | 'footer';
function createDefaultStyle(): ElementStyle;
function createDefaultTableCellStyle(): TableCellStyle;
function createDefaultTableCell(expression?: string): TableCell;
function createDefaultTableRow(cells: TableCell[], height: number): TableRow;
function createDefaultElement(id: string, kind: ElementKind, x: number, y: number, width: number, height: number): TemplateElement;
function scalePathSubpaths(subpaths: PathSubpath[], oldWidth: number, oldHeight: number, newWidth: number, newHeight: number): PathSubpath[];
function normalizeElement(raw: Record<string, unknown>): TemplateElement;
function syncLegacyReportFlags(template: ReportDocument): ReportDocument;
function checkReportDocument(raw: ReportDocument): void;
function normalizeTemplate(raw: ReportDocument): ReportDocument;
function createDefaultTemplate(name: string): ReportDocument;
```

#### Paths and anchors

```text
type PathAnchor = {
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  handleMode: 'symmetric' | 'independent';
};
type PathSubpath = {
  anchors: PathAnchor[];
  closed: boolean;
};
function createCornerAnchor(x: number, y: number): PathAnchor;
function createRectanglePath(width: number, height: number): PathSubpath[];
function buildRenderPathArrays(subpaths: PathSubpath[]): {
  commands: Uint8Array;
  coords: Float32Array;
};
function buildPathD(subpaths: PathSubpath[]): string;
function pathArraysToSubpaths(commands: Uint8Array, coords: Float32Array): PathSubpath[];
```

#### Table editing

```text
function tableBackground(style: TableCellStyle): string | null | undefined;
/** Get the Column Frame */
function getTableColumnFrame(element: TemplateElement): TemplateElement | null;
/** Get the Row Frame for the given section */
function getTableRowFrame(element: TemplateElement, section: TableSectionKey): TemplateElement | null;
/** Get the column definitions (from the Column Frame's tableColumns) */
function getTableColumns(element: TemplateElement): TableColumn[];
/** Get the column count */
function getTableColumnCount(element: TemplateElement): number;
/** Get the section rows */
function getTableSectionRows(element: TemplateElement, section: TableSectionKey): TableRow[];
```
