import type {
  ElementDef,
  FrameDef,
  FunctionShadingDef,
  ImageDef,
  MeshGradientDef,
  PageTransparencyGroupDef,
  ParagraphDef,
  PdfAxialRadialShadingDef,
  PdfSourceVectorDef,
  PdfSpecialColorDef,
  StaticTextDef,
  TilingPatternDef,
} from '../types/template.js'
import { isPrintColor } from '../renderer/color.js'
import { createRectanglePath, type PathSubpath } from './path.js'

export const DEFAULT_FONT_ID = 'builtin:NotoSansJP'
export const MATH_FONT_ID = 'builtin:STIXTwoMath'

export type TabStopDef = NonNullable<StaticTextDef['tabStops']>[number]

// Band types
export type BandType =
  | 'background'
  | 'draft'
  | 'title'
  | 'pageHeader'
  | 'columnHeader'
  | 'groupHeader'
  | 'detail'
  | 'groupFooter'
  | 'columnFooter'
  | 'pageFooter'
  | 'lastPageFooter'
  | 'summary'
  | 'noData'

// Element types
export type ElementKind =
  | 'staticText'
  | 'formField'
  | 'textField'
  | 'line'
  | 'rectangle'
  | 'ellipse'
  | 'path'
  | 'image'
  | 'svg'
  | 'frame'
  | 'table'
  | 'tableColumnFrame'
  | 'tableColumn'
  | 'tableRowFrame'
  | 'tableRow'
  | 'tableCell'
  | 'crosstab'
  | 'subreport'
  | 'barcode'
  | 'math'
  | 'break'

// Text alignment
export type HAlign = 'left' | 'center' | 'right' | 'justified'
export type VAlign = 'top' | 'middle' | 'bottom'
export type PdfTextMode = 'embedded' | 'outline' | 'system'

// Border
export type BorderSide = {
  width: number,
  color: string,
  style: 'solid' | 'dashed' | 'dotted'
}

export type Border = {
  top: BorderSide | null,
  bottom: BorderSide | null,
  left: BorderSide | null,
  right: BorderSide | null
}

// Padding
export type Padding = {
  top: number,
  bottom: number,
  left: number,
  right: number
}

// Element style
export type ElementStyle = {
  fontFamily: string,
  fontSize: number,
  bold: boolean,
  italic: boolean,
  underline: boolean,
  strikethrough: boolean,
  forecolor: string,
  backcolor: string,
  mode: 'transparent' | 'opaque',
  hAlign: HAlign,
  vAlign: VAlign,
  rotation: 0 | 90 | 180 | 270,
  border: Border,
  padding: Padding,
  opacity: number
}

export type TableCellStyle = {
  backcolorMode?: 'inherit' | 'none' | 'solid',
  hAlign: 'left' | 'center' | 'right',
  vAlign: 'top' | 'middle' | 'bottom',
  rotation: 0 | 90 | 180 | 270,
  backcolor: string,
  forecolor: string,
  fontFamily: string,
  fontSize: number,
  bold: boolean,
  italic: boolean,
  underline: boolean,
  strikethrough: boolean,
  lineSpacingType: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum',
  lineSpacingValue: number,
  letterSpacing: number,
  wordSpacing: number,
  firstLineIndent: number,
  leftIndent: number,
  rightIndent: number,
  wrap: boolean,
  shrinkToFit: boolean,
  minFontSize: number,
  fitWidth: boolean,
  outlineText: boolean,
  padding: number,
  border: Border,
  opacity: number
}

export type TableColumn = {
  width: number,
  minWidth?: number,
  maxWidth?: number,
  style: TableCellStyle
}

export type TableCell = {
  expression: string,
  colSpan: number,
  rowSpan: number,
  style: TableCellStyle,
  children: TemplateElement[]
}

export type TableRow = {
  height: number,
  cells: TableCell[]
}

// Crosstab
export type CrosstabGroup = {
  field: string
}

export type CrosstabMeasure = {
  field: string,
  calculation: 'sum' | 'count' | 'average' | 'min' | 'max',
  format: string
}

/**
* PDF painting properties that have no editable control in the design UI.
* They remain structured core semantics so import, editing, preview, and
* re-output all use the same renderer without flattening the PDF artwork.
*/
export type ImportedPdfRenderState = {
  /** Unit-square placement relative to an editable image's visible box. */
  imagePlacement?: [number, number, number, number, number, number],
  common: {
    pdfPaint?: ElementDef['pdfPaint'],
    blendMode?: ElementDef['blendMode'],
    overprintFill?: boolean,
    overprintStroke?: boolean,
    overprintMode?: ElementDef['overprintMode'],
    renderingIntent?: ElementDef['renderingIntent'],
    alphaIsShape?: boolean,
    textKnockout?: boolean,
    optionalContent?: ElementDef['optionalContent'],
  },
  text?: {
    baselineOffset?: number,
  },
  path?: {
    affineTransform?: [number, number, number, number, number, number],
    pdfSourceVector?: PdfSourceVectorDef,
    fillRule?: 'nonzero' | 'evenodd',
    strokeMiterLimit?: number,
    strokeDashoffset?: number,
  },
  image?: {
    pdfCmykJpeg?: ImageDef['pdfCmykJpeg'],
    pdfSourceImage?: ImageDef['pdfSourceImage'],
    affineTransform?: [number, number, number, number, number, number],
    interpolate?: boolean,
    alternates?: ImageDef['alternates'],
    opi?: ImageDef['opi'],
    measure?: ImageDef['measure'],
    pointData?: ImageDef['pointData'],
  },
  frame?: {
    clip?: boolean,
    rotation?: number,
    rotationOriginX?: number,
    rotationOriginY?: number,
    affineTransform?: [number, number, number, number, number, number],
    pdfForm?: FrameDef['pdfForm'],
    transparencyGroup?: boolean,
    isolated?: boolean,
    knockout?: boolean,
    softMask?: FrameDef['softMask'],
    deviceParams?: FrameDef['deviceParams'],
  },
}

export type DocumentGradient = {
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number,
  stops: { offset: number, color: string, opacity?: number }[],
  /** Exact imported PDF function/placement metadata; cleared by gradient edits. */
  pdfShading?: PdfAxialRadialShadingDef,
}

export type TemplateElement = {
  id: string,
  kind: ElementKind,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  expression: string,
  style: ElementStyle,

  // === Common to all elements ===
  styleName: string,
  positionType: 'float' | 'fixRelativeToTop' | 'fixRelativeToBottom',
  stretchType: 'noStretch' | 'containerHeight' | 'containerBottom',
  printWhenExpression: string,
  isRemoveLineWhenBlank: boolean,
  isPrintRepeatedValues: boolean,

  // === Common to text elements (staticText/textField) ===
  markup: 'none' | 'styled' | 'html',
  direction: 'ltr' | 'rtl' | 'auto',
  writingMode: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr',
  lineSpacingType: 'single' | '1.5' | 'double' | 'proportional' | 'fixed' | 'minimum',
  lineSpacingValue: number,
  letterSpacing: number,
  wordSpacing: number,
  horizontalScale: number,
  firstLineIndent: number,
  leftIndent: number,
  rightIndent: number,
  tabStops: TabStopDef[],
  tabStopWidth: number,
  paragraph: ParagraphDef | null,
  wrap: boolean,
  shrinkToFit: boolean,
  minFontSize: number,
  fitWidth: boolean,
  anchorName: string,
  bookmarkLevel: number,
  hyperlinkType: '' | 'reference' | 'localAnchor' | 'localPage' | 'remoteAnchor' | 'remotePage',
  hyperlinkTarget: string,
  hyperlinkRemoteDocument: string,
  outlineText: boolean,
  pdfTextMode: PdfTextMode,

  // === textField specific ===
  pattern: string,
  blankWhenNull: boolean,
  stretchWithOverflow: boolean,
  evaluationTime: 'now' | 'band' | 'column' | 'page' | 'group' | 'report' | 'auto',
  evaluationGroup: string,
  textTruncate: 'none' | 'truncate' | 'ellipsisChar' | 'ellipsisWord',

  // === line specific ===
  lineWidth: number,
  lineStyle: 'solid' | 'dashed' | 'dotted',
  lineColor: string,

  // === rectangle specific ===
  radius: number,
  topLeftRadius: number,
  topRightRadius: number,
  bottomRightRadius: number,
  bottomLeftRadius: number,
  fill: string,
  shapeFillType: 'none' | 'solid' | 'linear' | 'radial' | 'special',
  shapeComplexFill: PdfSpecialColorDef | null,
  shapeFillColor: string,
  shapeGradient: DocumentGradient,
  stroke: string,
  strokeWidth: number,

  // === path specific ===
  pathSubpaths: PathSubpath[],
  pathFillType: 'none' | 'solid' | 'linear' | 'radial' | 'mesh' | 'pattern' | 'special',
  /** Opaque complex fill preserved from PDF import (mesh gradient / tiling pattern; not editable in the UI) */
  pathComplexFill: MeshGradientDef | TilingPatternDef | FunctionShadingDef | PdfSpecialColorDef | null,
  pathFillColor: string,
  pathFillOpacity: number,
  pathGradient: DocumentGradient,
  pathStrokeOpacity: number,
  pathStrokeDash: number[],
  pathStrokeCap: 'butt' | 'round' | 'square',
  pathStrokeJoin: 'miter' | 'round' | 'bevel',

  // === image specific ===
  source: string,
  sourceExpression: string,
  sourceRect: { x: number, y: number, width: number, height: number } | null,
  scaleMode: 'clip' | 'fillFrame' | 'retainShape' | 'cover' | 'realSize',
  imageHAlign: 'left' | 'center' | 'right',
  imageVAlign: 'top' | 'middle' | 'bottom',
  onError: 'error' | 'blank' | 'icon',
  lazy: boolean,
  lockAspectRatio: boolean,

  // === svg specific ===
  svgContent: string,

  // === barcode specific ===
  barcodeType: string,
  showText: boolean,
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H',

  // === math specific ===
  formula: string,
  mathFontFamily: string,
  mathFontSize: number,
  mathColor: string,

  // === formField specific ===
  formFieldType: 'text' | 'checkbox' | 'radio' | 'pushbutton' | 'dropdown' | 'listbox' | 'signature',
  formFieldName: string,
  formFieldValue: string,
  formFieldChecked: string,
  formFieldExportValue: string,
  formFieldOptions: { value: string, label: string }[],
  formFieldEditable: boolean,
  formFieldMultiSelect: boolean,
  formFieldCaption: string,
  formFieldAction: string,
  formFieldMultiline: boolean,
  formFieldReadOnly: boolean,
  formFieldRequired: boolean,
  formFieldMaxLength: number,
  formFieldBorderColor: string,
  formFieldBackgroundColor: string,

  // === break specific ===
  breakType: 'page' | 'column',

  // === frame specific (clip path imported from PDF, not editable in the UI) ===
  frameClipPathD: string,
  frameClipPathRule: 'nonzero' | 'evenodd',
  importedPdfRenderState: ImportedPdfRenderState | null,
  /** Imported PDF vector geometry is immutable until explicitly unlocked. */
  pdfSourceLocked: boolean,

  // === subreport specific ===
  templateExpression: string,
  dataSourceExpression: string,

  // === table specific ===
  tableAutoWidth: boolean,
  tableColumns: TableColumn[],

  // === table child element specific ===
  tableSection: TableSectionKey | '',
  tableCellStyle: TableCellStyle,
  colSpan: number,
  rowSpan: number,

  // === crosstab specific ===
  crosstabRowGroups: CrosstabGroup[],
  crosstabColumnGroups: CrosstabGroup[],
  crosstabMeasures: CrosstabMeasure[],
  rowHeaderWidth: number,
  columnHeaderHeight: number,
  cellWidth: number,
  cellHeight: number,
  crosstabBorderColor: string,
  crosstabBorderWidth: number,
  showSubtotals: boolean,
  showGrandTotal: boolean,
  crosstabDataSourceExpression: string,

  // === Parent fit (applies to child elements of frame / tableColumn / tableCell) ===
  fitParentHorizontal: boolean,
  fitParentVertical: boolean,

  // === Container (frame, etc.) ===
  children: TemplateElement[]
}

// Band
export type Band = {
  /** Band identifier. Since multiple bands of the same type can exist, uniquely identify by id rather than type */
  id: string,
  type: BandType,
  /** groupHeader/groupFooter only: the name of the group it belongs to (reference to ReportGroup.name) */
  groupName?: string,
  height: number,
  startNewPage: boolean,
  splitType: 'Stretch' | 'Prevent' | 'Immediate',
  keepWithNext?: boolean,
  paragraph?: ParagraphDef,
  elements: TemplateElement[],
  printWhenExpression: string,
  enabled: boolean
}

/** Canonical top-to-bottom band order used when inserting a new band */
const BAND_INSERT_ORDER: BandType[] = [
  'background', 'draft', 'title', 'pageHeader', 'columnHeader', 'groupHeader',
  'detail', 'groupFooter', 'columnFooter', 'pageFooter', 'lastPageFooter', 'summary', 'noData',
]

export function insertBandInOrder(bands: Band[], band: Band): Band[] {
  const order = BAND_INSERT_ORDER.indexOf(band.type)
  for (let i = 0; i < bands.length; i++) {
    if (BAND_INSERT_ORDER.indexOf(bands[i]!.type) > order) {
      return [...bands.slice(0, i), band, ...bands.slice(i)]
    }
  }
  return [...bands, band]
}

// Group (control break)
export type ReportGroup = {
  name: string,
  expression: string,
  startNewPage: boolean,
  startNewColumn: boolean,
  reprintHeaderOnEachPage: boolean,
  resetPageNumber: boolean,
  keepTogether: boolean,
  minHeightToStartNewPage: number,
  footerPosition: 'normal' | 'stackAtBottom' | 'forceAtBottom' | 'collateAtBottom'
}

// Page settings
export type PageSettings = {
  size: string,
  width: number,
  height: number,
  marginTop: number,
  marginBottom: number,
  marginLeft: number,
  marginRight: number,
  orientation: 'portrait' | 'landscape',
  columnCount: number,
  columnWidth: number,
  columnSpacing: number,
  columnPrintOrder: 'vertical' | 'horizontal',
  transparencyGroup?: PageTransparencyGroupDef
}

/** Immutable authoring image. Positions and dimensions use paper coordinates in points. */
export interface DesignUnderlay<Image> {
  name: string
  page?: number
  image: Image
  ratio: number
  lockedRatio: boolean
  visible: boolean
  opacity: number
  x: number
  y: number
  width: number
  height: number
}

export function validUnderlayGeometry(u: DesignUnderlay<unknown>): boolean {
  return typeof u.name === 'string' && u.name.length > 0 &&
    (u.page === undefined || (Number.isSafeInteger(u.page) && u.page >= 1)) &&
    typeof u.visible === 'boolean' && typeof u.lockedRatio === 'boolean' &&
    [u.x, u.y, u.width, u.height, u.ratio, u.opacity].every(Number.isFinite) &&
    u.width > 0 && u.height > 0 && u.ratio > 0 && u.opacity >= 0 && u.opacity <= 1
}

export type ReportUnderlay = DesignUnderlay<Uint8Array<ArrayBuffer>>

/** Editable source. Only output bands enter the layout engine. */
export type ReportDocument = {
  reportVersion?: 1,
  underlay?: ReportUnderlay,
  name: string,
  layoutMode?: 'flow',
  reflow?: { maxPasses?: number },
  pageSettings: PageSettings,
  bands: Band[],
  groups: ReportGroup[],
  titleNewPage: boolean,
  summaryNewPage: boolean,
  summaryWithPageHeaderAndFooter: boolean,
  /** Opaque authoring metadata. Never used to locate print data. */
  testDataPath: string
}

/** Subreports and layout references never inherit the source paper. */
export function withoutReportUnderlay(document: ReportDocument): ReportDocument {
  if (document.underlay === undefined) return document
  const { underlay, ...content } = document
  return content
}

const INITIALLY_DISABLED_BAND_TYPES: BandType[] = ['background', 'lastPageFooter', 'noData']

function createAvailableBand(type: BandType, id: string, height: number): Band {
  return {
    id,
    type,
    height,
    startNewPage: false,
    splitType: 'Stretch',
    elements: [],
    printWhenExpression: '',
    enabled: false,
  }
}

function addMissingInitiallyDisabledBands(
  bands: Band[],
  pageSettings: PageSettings,
  usedIds: Set<string>,
): Band[] {
  let result = bands
  for (let i = 0; i < INITIALLY_DISABLED_BAND_TYPES.length; i++) {
    const type = INITIALLY_DISABLED_BAND_TYPES[i]!
    let exists = false
    for (let bandIndex = 0; bandIndex < result.length; bandIndex++) {
      if (result[bandIndex]!.type === type) {
        exists = true
        break
      }
    }
    if (exists) continue

    let id = 'band_' + type
    while (usedIds.has(id)) id += '_'
    usedIds.add(id)

    let height = 125
    if (type === 'background') {
      height = pageSettings.height - pageSettings.marginTop - pageSettings.marginBottom
    } else if (type === 'lastPageFooter') {
      height = 54
    }
    result = insertBandInOrder(result, createAvailableBand(type, id, height))
  }
  return result
}

export type TableSectionKey = 'header' | 'detail' | 'footer'

// Default style
export function createDefaultStyle(): ElementStyle {
  return {
    fontFamily: DEFAULT_FONT_ID,
    fontSize: 10,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    forecolor: '#000000',
    backcolor: '#FFFFFF',
    mode: 'transparent',
    hAlign: 'left',
    vAlign: 'top',
    rotation: 0,
    border: {
      top: null,
      bottom: null,
      left: null,
      right: null
    },
    padding: {
      top: 0,
      bottom: 0,
      left: 2,
      right: 2
    },
    opacity: 1.0
  }
}

export function createDefaultTableCellStyle(): TableCellStyle {
  return {
    hAlign: 'left',
    vAlign: 'middle',
    rotation: 0,
    backcolor: '#FFFFFF',
    forecolor: '#000000',
    fontFamily: DEFAULT_FONT_ID,
    fontSize: 10,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    lineSpacingType: 'single',
    lineSpacingValue: 0,
    letterSpacing: 0,
    wordSpacing: 0,
    firstLineIndent: 0,
    leftIndent: 0,
    rightIndent: 0,
    wrap: true,
    shrinkToFit: false,
    minFontSize: 4,
    fitWidth: false,
    outlineText: false,
    padding: 2,
    border: {
      top: null,
      bottom: { width: 0.5, color: '#000000', style: 'solid' },
      left: null,
      right: { width: 0.5, color: '#000000', style: 'solid' },
    },
    opacity: 1,
  }
}

export function createDefaultTableCell(expression: string = ''): TableCell {
  return {
    expression,
    colSpan: 1,
    rowSpan: 1,
    style: createDefaultTableCellStyle(),
    children: [],
  }
}

export function createDefaultTableRow(cells: TableCell[], height: number): TableRow {
  return {
    height,
    cells,
  }
}

function defaultGradient(): DocumentGradient {
  return {
    x1: 0,
    y1: 0,
    x2: 1,
    y2: 0,
    cx: 0.5,
    cy: 0.5,
    r: 0.5,
    stops: [
      { offset: 0, color: '#FFFFFF' },
      { offset: 1, color: '#000000' },
    ],
  }
}

export function createDefaultElement(
  id: string, kind: ElementKind, x: number, y: number, width: number, height: number
): TemplateElement {
  const base: TemplateElement = {
    id, kind, x, y, width, height,
    text: '',
    expression: '',
    style: createDefaultStyle(),

    // Common to all elements
    styleName: '',
    positionType: 'fixRelativeToTop',
    stretchType: 'noStretch',
    printWhenExpression: '',
    isRemoveLineWhenBlank: false,
    isPrintRepeatedValues: true,

    // Common to text elements
    markup: 'none',
    direction: 'ltr',
    writingMode: 'horizontal-tb',
    lineSpacingType: 'single',
    lineSpacingValue: 0,
    letterSpacing: 0,
    wordSpacing: 0,
    horizontalScale: 1,
    firstLineIndent: 0,
    leftIndent: 0,
    rightIndent: 0,
    tabStops: [],
    tabStopWidth: 40,
    paragraph: null,
    wrap: true,
    shrinkToFit: false,
    minFontSize: 4,
    fitWidth: false,
    anchorName: '',
    bookmarkLevel: 0,
    hyperlinkType: '',
    hyperlinkTarget: '',
    hyperlinkRemoteDocument: '',
    outlineText: false,
    pdfTextMode: 'embedded',
    frameClipPathD: '',
    frameClipPathRule: 'nonzero',
    importedPdfRenderState: null,
    pdfSourceLocked: false,

    // textField specific
    pattern: '',
    blankWhenNull: false,
    stretchWithOverflow: false,
    evaluationTime: 'now',
    evaluationGroup: '',
    textTruncate: 'none',

    // line specific
    lineWidth: 1,
    lineStyle: 'solid',
    lineColor: '#000000',

    // rectangle specific
    radius: 0,
    topLeftRadius: 0,
    topRightRadius: 0,
    bottomRightRadius: 0,
    bottomLeftRadius: 0,
    fill: '',
    shapeFillType: 'none',
    shapeComplexFill: null,
    shapeFillColor: '#FFFFFF',
    shapeGradient: defaultGradient(),
    stroke: '#000000',
    strokeWidth: 1,
    pathSubpaths: createRectanglePath(width, height),
    pathFillType: 'solid',
    pathComplexFill: null,
    pathFillColor: '#FFFFFF',
    pathFillOpacity: 1,
    pathGradient: defaultGradient(),
    pathStrokeOpacity: 1,
    pathStrokeDash: [],
    pathStrokeCap: 'butt',
    pathStrokeJoin: 'miter',

    // image specific
    source: '',
    sourceExpression: '',
    sourceRect: null,
    scaleMode: 'retainShape',
    imageHAlign: 'center',
    imageVAlign: 'middle',
    onError: 'error',
    lazy: false,
    lockAspectRatio: false,

    // svg specific
    svgContent: '',

    // barcode specific
    barcodeType: 'qr',
    showText: true,
    errorCorrectionLevel: 'M',

    // math specific
    formula: '',
    mathFontFamily: MATH_FONT_ID,
    mathFontSize: 10,
    mathColor: '#000000',

    // formField specific
    formFieldType: 'text',
    formFieldName: '',
    formFieldValue: '',
    formFieldChecked: '',
    formFieldExportValue: '',
    formFieldOptions: [],
    formFieldEditable: false,
    formFieldMultiSelect: false,
    formFieldCaption: '',
    formFieldAction: '',
    formFieldMultiline: false,
    formFieldReadOnly: false,
    formFieldRequired: false,
    formFieldMaxLength: 0,
    formFieldBorderColor: '#999999',
    formFieldBackgroundColor: '',

    // break specific
    breakType: 'page',

    // subreport specific
    templateExpression: '',
    dataSourceExpression: '',

    // table specific
    tableAutoWidth: false,
    tableColumns: [],

    // table child element specific
    tableSection: '',
    tableCellStyle: createDefaultTableCellStyle(),
    colSpan: 1,
    rowSpan: 1,

    // crosstab specific
    crosstabRowGroups: [],
    crosstabColumnGroups: [],
    crosstabMeasures: [],
    rowHeaderWidth: 80,
    columnHeaderHeight: 20,
    cellWidth: 60,
    cellHeight: 20,
    crosstabBorderColor: '#000000',
    crosstabBorderWidth: 1,
    showSubtotals: false,
    showGrandTotal: false,
    crosstabDataSourceExpression: '',

    // Parent fit
    fitParentHorizontal: false,
    fitParentVertical: false,

    // Container
    children: [],
  }

  // Override default values based on kind
  switch (kind) {
    case 'staticText':
      base.text = 'Static Text'
      break
    case 'textField':
      base.expression = ''
      break
    case 'barcode':
      base.expression = ''
      break
    case 'image':
      base.lockAspectRatio = true
      break
    case 'path':
      base.fill = ''
      base.stroke = '#000000'
      base.pathFillColor = '#FFFFFF'
      break
    case 'math':
      base.formula = 'x^2 + y^2'
      break
    case 'formField':
      base.formFieldName = 'field1'
      break
    case 'table':
      base.children = buildDefaultTableChildren(id)
      // Table outer border on all four sides; cells only bottom+right so borders don't overlap
      base.style.border = {
        top: { width: 0.5, color: '#000000', style: 'solid' },
        bottom: { width: 0.5, color: '#000000', style: 'solid' },
        left: { width: 0.5, color: '#000000', style: 'solid' },
        right: { width: 0.5, color: '#000000', style: 'solid' },
      }
      break
  }

  return base
}

function buildDefaultTableChildren(tableId: string): TemplateElement[] {
  // Header row: has Column elements
  const hCol1 = createDefaultElement(tableId + '_hc0_0', 'tableColumn', 0, 0, 0, 0)
  hCol1.expression = '"Column 1"'
  const hCol2 = createDefaultElement(tableId + '_hc0_1', 'tableColumn', 0, 0, 0, 0)
  hCol2.expression = '"Column 2"'
  const headerRow = createDefaultElement(tableId + '_hr0', 'tableRow', 0, 0, 0, 20)
  headerRow.children = [hCol1, hCol2]

  // Column Frame: column definitions + header row
  const columnFrame = createDefaultElement(tableId + '_cf', 'tableColumnFrame', 0, 0, 0, 0)
  // Column style uses default font/color (borders are held per cell)
  const defaultColumnStyle = createDefaultTableCellStyle()
  defaultColumnStyle.border = { top: null, bottom: null, left: null, right: null }
  const defaultColumnStyle2 = createDefaultTableCellStyle()
  defaultColumnStyle2.border = { top: null, bottom: null, left: null, right: null }
  columnFrame.tableColumns = [
    { width: 80, style: defaultColumnStyle },
    { width: 80, style: defaultColumnStyle2 },
  ]
  columnFrame.children = [headerRow]

  // Detail row: has Cell elements
  const dCell1 = createDefaultElement(tableId + '_dc0_0', 'tableCell', 0, 0, 0, 0)
  dCell1.expression = '"Cell 1"'
  const dCell2 = createDefaultElement(tableId + '_dc0_1', 'tableCell', 0, 0, 0, 0)
  dCell2.expression = '"Cell 2"'
  const detailRow = createDefaultElement(tableId + '_dr0', 'tableRow', 0, 0, 0, 18)
  detailRow.children = [dCell1, dCell2]

  // Row Frame (detail)
  const detailFrame = createDefaultElement(tableId + '_df', 'tableRowFrame', 0, 0, 0, 0)
  detailFrame.tableSection = 'detail'
  detailFrame.children = [detailRow]

  // Row Frame (footer)
  const footerFrame = createDefaultElement(tableId + '_ff', 'tableRowFrame', 0, 0, 0, 0)
  footerFrame.tableSection = 'footer'

  return [columnFrame, detailFrame, footerFrame]
}

// Template normalization (fills in default values when loading JSON)

/** Reference default style values (used to fill in missing properties) */
const DEFAULT_STYLE = createDefaultStyle()
const DEFAULT_TABLE_CELL_STYLE = createDefaultTableCellStyle()

/** Reference default element values (used to fill in missing properties) */
const DEFAULT_ELEMENT = createDefaultElement('_', 'staticText', 0, 0, 0, 0)

function hasAnyBorder(border: Border): boolean {
  return border.top !== null || border.bottom !== null || border.left !== null || border.right !== null
}

function emptyBorder(): Border {
  return { top: null, bottom: null, left: null, right: null }
}

function defaultTableBorderSide(): BorderSide {
  return { width: 0.5, color: '#000000', style: 'solid' }
}

// Only actual colors belong in ColorInput. Absence is represented by the
// enclosing paint, border or mode property before reaching this point.
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function requireColor(value: string, field: string): string {
  if (HEX_COLOR.test(value.trim()) || isPrintColor(value)) return value
  throw new Error(`${field}: 色の指定が不正です (${JSON.stringify(value)})`)
}

function normalizeBorderSide(raw: unknown, table = false): BorderSide | null {
  if (raw === undefined) return table ? defaultTableBorderSide() : null
  if (raw === null) return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.width !== 'number' || typeof obj.color !== 'string') throw new Error('罫線の width と color を指定してください')
  return { width: obj.width, color: requireColor(obj.color, 'border.color'), style: typeof obj.style === 'string' ? obj.style as BorderSide['style'] : 'solid' }
}

function normalizeStyle(raw: Record<string, unknown>): ElementStyle {
  const d = DEFAULT_STYLE
  const border = raw.border as Record<string, unknown> | undefined
  const padding = raw.padding as Record<string, unknown> | undefined
  return {
    fontFamily: typeof raw.fontFamily === 'string' ? raw.fontFamily : d.fontFamily,
    fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : d.fontSize,
    bold: typeof raw.bold === 'boolean' ? raw.bold : d.bold,
    italic: typeof raw.italic === 'boolean' ? raw.italic : d.italic,
    underline: typeof raw.underline === 'boolean' ? raw.underline : d.underline,
    strikethrough: typeof raw.strikethrough === 'boolean' ? raw.strikethrough : d.strikethrough,
    forecolor: typeof raw.forecolor === 'string' ? requireColor(raw.forecolor, 'style.forecolor') : d.forecolor,
    backcolor: typeof raw.backcolor === 'string' ? requireColor(raw.backcolor, 'style.backcolor') : d.backcolor,
    mode: raw.mode === 'opaque' ? 'opaque' : raw.mode === 'transparent' ? 'transparent' : d.mode,
    hAlign: typeof raw.hAlign === 'string' ? raw.hAlign as ElementStyle['hAlign'] : d.hAlign,
    vAlign: typeof raw.vAlign === 'string' ? raw.vAlign as ElementStyle['vAlign'] : d.vAlign,
    rotation: typeof raw.rotation === 'number' ? raw.rotation as ElementStyle['rotation'] : d.rotation,
    border: border !== undefined && border !== null ? {
      top: normalizeBorderSide(border.top),
      bottom: normalizeBorderSide(border.bottom),
      left: normalizeBorderSide(border.left),
      right: normalizeBorderSide(border.right),
    } : { top: null, bottom: null, left: null, right: null },
    padding: padding !== undefined && padding !== null ? {
      top: typeof padding.top === 'number' ? padding.top : d.padding.top,
      bottom: typeof padding.bottom === 'number' ? padding.bottom : d.padding.bottom,
      left: typeof padding.left === 'number' ? padding.left : d.padding.left,
      right: typeof padding.right === 'number' ? padding.right : d.padding.right,
    } : { top: d.padding.top, bottom: d.padding.bottom, left: d.padding.left, right: d.padding.right },
    opacity: typeof raw.opacity === 'number' ? raw.opacity : d.opacity,
  }
}

function normalizeTableCellStyle(raw: Record<string, unknown> | undefined): TableCellStyle {
  const border = raw?.border as Record<string, unknown> | undefined
  // lineSpacing supports both the editor internal form and the core form.
  const lineSpacingObj = raw?.lineSpacing as { type?: string; value?: number } | undefined
  let lineSpacingType = DEFAULT_TABLE_CELL_STYLE.lineSpacingType as TableCellStyle['lineSpacingType']
  let lineSpacingValue = DEFAULT_TABLE_CELL_STYLE.lineSpacingValue
  if (typeof raw?.lineSpacingType === 'string') {
    lineSpacingType = raw.lineSpacingType as TableCellStyle['lineSpacingType']
    lineSpacingValue = typeof raw?.lineSpacingValue === 'number' ? raw.lineSpacingValue : 0
  } else if (lineSpacingObj && typeof lineSpacingObj.type === 'string') {
    lineSpacingType = lineSpacingObj.type as TableCellStyle['lineSpacingType']
    lineSpacingValue = typeof lineSpacingObj.value === 'number' ? lineSpacingObj.value : 0
  }
  return {
    hAlign: typeof raw?.hAlign === 'string' ? raw.hAlign as TableCellStyle['hAlign'] : DEFAULT_TABLE_CELL_STYLE.hAlign,
    vAlign: typeof raw?.vAlign === 'string' ? raw.vAlign as TableCellStyle['vAlign'] : DEFAULT_TABLE_CELL_STYLE.vAlign,
    rotation: typeof raw?.rotation === 'number' ? raw.rotation as TableCellStyle['rotation'] : DEFAULT_TABLE_CELL_STYLE.rotation,
    backcolorMode: raw?.backcolorMode === 'inherit' || raw?.backcolorMode === 'none' || raw?.backcolorMode === 'solid' ? raw.backcolorMode : undefined,
    backcolor: typeof raw?.backcolor === 'string' ? requireColor(raw.backcolor, 'table.backcolor') : DEFAULT_TABLE_CELL_STYLE.backcolor,
    forecolor: typeof raw?.forecolor === 'string' ? requireColor(raw.forecolor, 'table.forecolor') : DEFAULT_TABLE_CELL_STYLE.forecolor,
    fontFamily: typeof raw?.fontFamily === 'string' ? raw.fontFamily : typeof raw?.fontId === 'string' ? raw.fontId as string : DEFAULT_TABLE_CELL_STYLE.fontFamily,
    fontSize: typeof raw?.fontSize === 'number' ? raw.fontSize : DEFAULT_TABLE_CELL_STYLE.fontSize,
    bold: typeof raw?.bold === 'boolean' ? raw.bold : DEFAULT_TABLE_CELL_STYLE.bold,
    italic: typeof raw?.italic === 'boolean' ? raw.italic : DEFAULT_TABLE_CELL_STYLE.italic,
    underline: typeof raw?.underline === 'boolean' ? raw.underline : DEFAULT_TABLE_CELL_STYLE.underline,
    strikethrough: typeof raw?.strikethrough === 'boolean' ? raw.strikethrough : DEFAULT_TABLE_CELL_STYLE.strikethrough,
    lineSpacingType,
    lineSpacingValue,
    letterSpacing: typeof raw?.letterSpacing === 'number' ? raw.letterSpacing : DEFAULT_TABLE_CELL_STYLE.letterSpacing,
    wordSpacing: typeof raw?.wordSpacing === 'number' ? raw.wordSpacing : DEFAULT_TABLE_CELL_STYLE.wordSpacing,
    firstLineIndent: typeof raw?.firstLineIndent === 'number' ? raw.firstLineIndent : DEFAULT_TABLE_CELL_STYLE.firstLineIndent,
    leftIndent: typeof raw?.leftIndent === 'number' ? raw.leftIndent : DEFAULT_TABLE_CELL_STYLE.leftIndent,
    rightIndent: typeof raw?.rightIndent === 'number' ? raw.rightIndent : DEFAULT_TABLE_CELL_STYLE.rightIndent,
    wrap: typeof raw?.wrap === 'boolean' ? raw.wrap : DEFAULT_TABLE_CELL_STYLE.wrap,
    shrinkToFit: typeof raw?.shrinkToFit === 'boolean' ? raw.shrinkToFit : DEFAULT_TABLE_CELL_STYLE.shrinkToFit,
    minFontSize: typeof raw?.minFontSize === 'number' ? raw.minFontSize : DEFAULT_TABLE_CELL_STYLE.minFontSize,
    fitWidth: typeof raw?.fitWidth === 'boolean' ? raw.fitWidth : DEFAULT_TABLE_CELL_STYLE.fitWidth,
    outlineText: typeof raw?.outlineText === 'boolean' ? raw.outlineText : DEFAULT_TABLE_CELL_STYLE.outlineText,
    padding: typeof raw?.padding === 'number' ? raw.padding : DEFAULT_TABLE_CELL_STYLE.padding,
    border: border !== undefined && border !== null ? {
      top: normalizeBorderSide(border.top, true),
      bottom: normalizeBorderSide(border.bottom, true),
      left: normalizeBorderSide(border.left, true),
      right: normalizeBorderSide(border.right, true),
    } : {
      top: defaultTableBorderSide(),
      bottom: defaultTableBorderSide(),
      left: defaultTableBorderSide(),
      right: defaultTableBorderSide(),
    },
    opacity: typeof raw?.opacity === 'number' ? raw.opacity : DEFAULT_TABLE_CELL_STYLE.opacity,
  }
}

function normalizeTableCell(raw: Record<string, unknown>): TableCell {
  // Migrate the old text+expression form by converting text to a quoted expression when present.
  let expression = ''
  if (typeof raw.expression === 'string' && raw.expression !== '') {
    expression = raw.expression
  } else if (typeof raw.text === 'string' && raw.text !== '') {
    expression = '"' + raw.text.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
  }
  return {
    expression,
    colSpan: typeof raw.colSpan === 'number' && raw.colSpan > 0 ? raw.colSpan : 1,
    rowSpan: typeof raw.rowSpan === 'number' && raw.rowSpan > 0 ? raw.rowSpan : 1,
    style: normalizeTableCellStyle(raw.style as Record<string, unknown> | undefined),
    children: Array.isArray(raw.children) ? (raw.children as Record<string, unknown>[]).map(normalizeElement) : [],
  }
}

function normalizeTableRow(raw: Record<string, unknown>): TableRow {
  const cells = Array.isArray(raw.cells)
    ? (raw.cells as Record<string, unknown>[]).map(normalizeTableCell)
    : []
  return {
    height: typeof raw.height === 'number' ? raw.height : 18,
    cells,
  }
}

function normalizeTableColumn(raw: Record<string, unknown>): TableColumn {
  return {
    width: typeof raw.width === 'number' ? raw.width : 80,
    minWidth: typeof raw.minWidth === 'number' && Number.isFinite(raw.minWidth) && raw.minWidth >= 0 ? raw.minWidth : undefined,
    maxWidth: typeof raw.maxWidth === 'number' && Number.isFinite(raw.maxWidth) && raw.maxWidth > 0 ? raw.maxWidth : undefined,
    style: normalizeTableCellStyle(raw.style as Record<string, unknown> | undefined),
  }
}

function normalizeTabStops(value: unknown): TabStopDef[] {
  if (!Array.isArray(value)) return []
  const result: TabStopDef[] = []
  for (let i = 0; i < value.length; i++) {
    const entry = value[i]
    if (entry === null || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    if (typeof record.position !== 'number' || !Number.isFinite(record.position) || record.position < 0) continue
    const alignment = record.alignment === 'left' || record.alignment === 'center' || record.alignment === 'right' || record.alignment === 'decimal'
      ? record.alignment
      : undefined
    const alignOn = typeof record.alignOn === 'string' && record.alignOn !== '' ? record.alignOn : undefined
    result.push({
      position: record.position,
      ...(alignment !== undefined ? { alignment } : {}),
      ...(alignOn !== undefined ? { alignOn } : {}),
    })
  }
  return result
}

function normalizeParagraphDef(value: unknown): ParagraphDef | null {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const out: ParagraphDef = {}
  let hasField = false
  if (typeof record.orphans === 'number' && Number.isInteger(record.orphans) && record.orphans > 0) {
    out.orphans = record.orphans
    hasField = true
  }
  if (typeof record.widows === 'number' && Number.isInteger(record.widows) && record.widows > 0) {
    out.widows = record.widows
    hasField = true
  }
  if (typeof record.japanese === 'boolean') {
    out.japanese = record.japanese
    hasField = true
  }
  if (typeof record.hangingPunctuation === 'boolean') {
    out.hangingPunctuation = record.hangingPunctuation
    hasField = true
  }
  if (record.float !== undefined && record.float !== null && typeof record.float === 'object' && !Array.isArray(record.float)) {
    out.float = record.float as ParagraphDef['float']
    hasField = true
  }
  if (record.footnote !== undefined && record.footnote !== null && typeof record.footnote === 'object' && !Array.isArray(record.footnote)) {
    out.footnote = record.footnote as ParagraphDef['footnote']
    hasField = true
  }
  return hasField ? out : null
}

function normalizeImageSourceRect(value: unknown): { x: number, y: number, width: number, height: number } | null {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  if (typeof record.x !== 'number' || typeof record.y !== 'number' || typeof record.width !== 'number' || typeof record.height !== 'number') return null
  if (!Number.isFinite(record.x) || !Number.isFinite(record.y) || !Number.isFinite(record.width) || !Number.isFinite(record.height)) return null
  if (record.width <= 0 || record.height <= 0) return null
  return { x: record.x, y: record.y, width: record.width, height: record.height }
}

function normalizeCrosstabGroup(raw: Record<string, unknown>): CrosstabGroup {
  return {
    field: typeof raw.field === 'string' ? raw.field : '',
  }
}

function normalizeCrosstabMeasure(raw: Record<string, unknown>): CrosstabMeasure {
  return {
    field: typeof raw.field === 'string' ? raw.field : '',
    calculation: typeof raw.calculation === 'string' ? raw.calculation as CrosstabMeasure['calculation'] : 'sum',
    format: typeof raw.format === 'string' ? raw.format : '',
  }
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number'
}

function normalizePathSubpaths(value: unknown): PathSubpath[] {
  if (!Array.isArray(value)) return createRectanglePath(0, 0)
  const subpaths: PathSubpath[] = []
  for (let si = 0; si < value.length; si++) {
    const rawSubpath = value[si]
    if (rawSubpath === null || typeof rawSubpath !== 'object') continue
    const subpathRecord = rawSubpath as Record<string, unknown>
    const rawAnchors = subpathRecord.anchors
    if (!Array.isArray(rawAnchors)) continue
    const anchors: PathSubpath['anchors'] = []
    for (let ai = 0; ai < rawAnchors.length; ai++) {
      const rawAnchor = rawAnchors[ai]
      if (rawAnchor === null || typeof rawAnchor !== 'object') continue
      const a = rawAnchor as Record<string, unknown>
      if (!isNumber(a.x) || !isNumber(a.y)) continue
      anchors.push({
        x: a.x,
        y: a.y,
        inX: isNumber(a.inX) ? a.inX : a.x,
        inY: isNumber(a.inY) ? a.inY : a.y,
        outX: isNumber(a.outX) ? a.outX : a.x,
        outY: isNumber(a.outY) ? a.outY : a.y,
        handleMode: a.handleMode === 'symmetric' ? 'symmetric' : 'independent',
      })
    }
    if (anchors.length > 0) subpaths.push({ anchors, closed: subpathRecord.closed === true })
  }
  return subpaths.length > 0 ? subpaths : createRectanglePath(0, 0)
}

function normalizeGradient(value: Record<string, unknown> | undefined, field: string): DocumentGradient {
  const defaultValue = DEFAULT_ELEMENT.pathGradient
  if (value === undefined) return defaultGradient()
  const rawStops = value.stops
  const stops = Array.isArray(rawStops)
    ? rawStops.map(function (stop) {
      const s = stop as Record<string, unknown>
      return {
        offset: typeof s.offset === 'number' ? s.offset : 0,
        color: typeof s.color === 'string' ? requireColor(s.color, field + '.stops.color') : '#000000',
        opacity: typeof s.opacity === 'number' ? s.opacity : undefined,
      }
    })
    : defaultGradient().stops
  return {
    x1: typeof value.x1 === 'number' ? value.x1 : defaultValue.x1,
    y1: typeof value.y1 === 'number' ? value.y1 : defaultValue.y1,
    x2: typeof value.x2 === 'number' ? value.x2 : defaultValue.x2,
    y2: typeof value.y2 === 'number' ? value.y2 : defaultValue.y2,
    cx: typeof value.cx === 'number' ? value.cx : defaultValue.cx,
    cy: typeof value.cy === 'number' ? value.cy : defaultValue.cy,
    r: typeof value.r === 'number' ? value.r : defaultValue.r,
    stops,
    pdfShading: normalizePdfShading(value.pdfShading),
  }
}

function normalizePdfShading(value: unknown): PdfAxialRadialShadingDef | undefined {
  if (value === undefined) return undefined
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('PDFグラデーション保持情報の形式が不正です')
  }
  return value as PdfAxialRadialShadingDef
}

export function scalePathSubpaths(subpaths: PathSubpath[], oldWidth: number, oldHeight: number, newWidth: number, newHeight: number): PathSubpath[] {
  const sx = oldWidth === 0 ? 1 : newWidth / oldWidth
  const sy = oldHeight === 0 ? 1 : newHeight / oldHeight
  return subpaths.map(function (subpath) {
    return {
      closed: subpath.closed,
      anchors: subpath.anchors.map(function (a) {
        return {
          x: a.x * sx,
          y: a.y * sy,
          inX: a.inX * sx,
          inY: a.inY * sy,
          outX: a.outX * sx,
          outY: a.outY * sy,
          handleMode: a.handleMode,
        }
      }),
    }
  })
}

// Older templates and clipboard data used 'transparent' for absent paint.
function normalizeElementPaint(element: TemplateElement): void {
  if (element.stroke === 'transparent') element.stroke = ''
  if (element.formFieldBorderColor === 'transparent') element.formFieldBorderColor = ''
  if (element.formFieldBackgroundColor === 'transparent') element.formFieldBackgroundColor = ''
  if (element.fill === 'transparent') element.fill = ''
  if (element.shapeFillColor === 'transparent' || element.shapeFillColor === '') {
    if (element.shapeFillType === 'solid') element.shapeFillType = 'none'
    element.shapeFillColor = DEFAULT_ELEMENT.shapeFillColor
  }
  if (element.pathFillColor === 'transparent' || element.pathFillColor === '') {
    if (element.pathFillType === 'solid') element.pathFillType = 'none'
    element.pathFillColor = DEFAULT_ELEMENT.pathFillColor
  }
  if (element.stroke !== '') requireColor(element.stroke, 'stroke')
  if (element.formFieldBorderColor !== '') requireColor(element.formFieldBorderColor, 'formFieldBorderColor')
  if (element.formFieldBackgroundColor !== '') requireColor(element.formFieldBackgroundColor, 'formFieldBackgroundColor')
  requireColor(element.shapeFillColor, 'shapeFillColor')
  requireColor(element.pathFillColor, 'pathFillColor')
  requireColor(element.lineColor, 'lineColor')
  requireColor(element.mathColor, 'mathColor')
  requireColor(element.crosstabBorderColor, 'crosstabBorderColor')
}

export function normalizeElement(raw: Record<string, unknown>): TemplateElement {
  const d = DEFAULT_ELEMENT
  const kind = typeof raw.kind === 'string' ? raw.kind as ElementKind : d.kind
  const style = raw.style !== undefined && raw.style !== null && typeof raw.style === 'object'
    ? normalizeStyle(raw.style as Record<string, unknown>)
    : createDefaultStyle()
  const normalizedStyle = (kind === 'line' || kind === 'rectangle' || kind === 'ellipse' || kind === 'path') && hasAnyBorder(style.border)
    ? { ...style, border: emptyBorder() }
    : style

  const children = Array.isArray(raw.children)
    ? (raw.children as Record<string, unknown>[]).map(normalizeElement)
    : []
  const rawRadius = typeof raw.radius === 'number' ? raw.radius : d.radius
  const topLeftRadius = typeof raw.topLeftRadius === 'number' ? raw.topLeftRadius : rawRadius
  const topRightRadius = typeof raw.topRightRadius === 'number' ? raw.topRightRadius : rawRadius
  const bottomRightRadius = typeof raw.bottomRightRadius === 'number' ? raw.bottomRightRadius : rawRadius
  const bottomLeftRadius = typeof raw.bottomLeftRadius === 'number' ? raw.bottomLeftRadius : rawRadius
  const radius = topLeftRadius === topRightRadius
    && topLeftRadius === bottomRightRadius
    && topLeftRadius === bottomLeftRadius
    ? topLeftRadius
    : 0
  const rawFill = typeof raw.fill === 'string' ? raw.fill : ''
  const shapeFillType = typeof raw.shapeFillType === 'string'
    ? raw.shapeFillType as TemplateElement['shapeFillType']
    : (rawFill !== '' && rawFill !== 'transparent' ? 'solid' : d.shapeFillType)
  const shapeFillColor = typeof raw.shapeFillColor === 'string'
    ? raw.shapeFillColor
    : (rawFill !== '' ? rawFill : d.shapeFillColor)

  const element: TemplateElement = {
    id: typeof raw.id === 'string' ? raw.id : '',
    kind,
    x: typeof raw.x === 'number' ? raw.x : d.x,
    y: typeof raw.y === 'number' ? raw.y : d.y,
    width: typeof raw.width === 'number' ? raw.width : d.width,
    height: typeof raw.height === 'number' ? raw.height : d.height,
    text: typeof raw.text === 'string' ? raw.text : d.text,
    expression: typeof raw.expression === 'string' ? raw.expression : d.expression,
    style: normalizedStyle,
    styleName: typeof raw.styleName === 'string' ? raw.styleName : d.styleName,
    positionType: typeof raw.positionType === 'string' ? raw.positionType as TemplateElement['positionType'] : d.positionType,
    stretchType: typeof raw.stretchType === 'string' ? raw.stretchType as TemplateElement['stretchType'] : d.stretchType,
    printWhenExpression: typeof raw.printWhenExpression === 'string' ? raw.printWhenExpression : d.printWhenExpression,
    isRemoveLineWhenBlank: typeof raw.isRemoveLineWhenBlank === 'boolean' ? raw.isRemoveLineWhenBlank : d.isRemoveLineWhenBlank,
    isPrintRepeatedValues: typeof raw.isPrintRepeatedValues === 'boolean' ? raw.isPrintRepeatedValues : d.isPrintRepeatedValues,
    markup: typeof raw.markup === 'string' ? raw.markup as TemplateElement['markup'] : d.markup,
    direction: typeof raw.direction === 'string' ? raw.direction as TemplateElement['direction'] : d.direction,
    writingMode: typeof raw.writingMode === 'string' ? raw.writingMode as TemplateElement['writingMode'] : d.writingMode,
    lineSpacingType: typeof raw.lineSpacingType === 'string' ? raw.lineSpacingType as TemplateElement['lineSpacingType'] : d.lineSpacingType,
    lineSpacingValue: typeof raw.lineSpacingValue === 'number' ? raw.lineSpacingValue : d.lineSpacingValue,
    letterSpacing: typeof raw.letterSpacing === 'number' ? raw.letterSpacing : d.letterSpacing,
    wordSpacing: typeof raw.wordSpacing === 'number' ? raw.wordSpacing : d.wordSpacing,
    horizontalScale: typeof raw.horizontalScale === 'number' ? raw.horizontalScale : d.horizontalScale,
    firstLineIndent: typeof raw.firstLineIndent === 'number' ? raw.firstLineIndent : d.firstLineIndent,
    leftIndent: typeof raw.leftIndent === 'number' ? raw.leftIndent : d.leftIndent,
    rightIndent: typeof raw.rightIndent === 'number' ? raw.rightIndent : d.rightIndent,
    tabStops: normalizeTabStops(raw.tabStops),
    tabStopWidth: typeof raw.tabStopWidth === 'number' ? raw.tabStopWidth : d.tabStopWidth,
    paragraph: normalizeParagraphDef(raw.paragraph),
    wrap: typeof raw.wrap === 'boolean' ? raw.wrap : d.wrap,
    shrinkToFit: typeof raw.shrinkToFit === 'boolean' ? raw.shrinkToFit : d.shrinkToFit,
    minFontSize: typeof raw.minFontSize === 'number' ? raw.minFontSize : d.minFontSize,
    fitWidth: typeof raw.fitWidth === 'boolean' ? raw.fitWidth : d.fitWidth,
    anchorName: typeof raw.anchorName === 'string' ? raw.anchorName : d.anchorName,
    bookmarkLevel: typeof raw.bookmarkLevel === 'number' ? raw.bookmarkLevel : d.bookmarkLevel,
    hyperlinkType: typeof raw.hyperlinkType === 'string' ? raw.hyperlinkType as TemplateElement['hyperlinkType'] : d.hyperlinkType,
    hyperlinkTarget: typeof raw.hyperlinkTarget === 'string' ? raw.hyperlinkTarget : d.hyperlinkTarget,
    hyperlinkRemoteDocument: typeof raw.hyperlinkRemoteDocument === 'string' ? raw.hyperlinkRemoteDocument : d.hyperlinkRemoteDocument,
    outlineText: false,
    pdfTextMode: raw.pdfTextMode === 'outline' || raw.pdfTextMode === 'system' || raw.pdfTextMode === 'embedded'
      ? raw.pdfTextMode
      : raw.outlineText === true ? 'outline' : d.pdfTextMode,
    frameClipPathD: typeof raw.frameClipPathD === 'string' ? raw.frameClipPathD : d.frameClipPathD,
    frameClipPathRule: raw.frameClipPathRule === 'evenodd' ? 'evenodd' : d.frameClipPathRule,
    importedPdfRenderState: raw.importedPdfRenderState !== undefined && raw.importedPdfRenderState !== null
      ? raw.importedPdfRenderState as ImportedPdfRenderState
      : null,
    pdfSourceLocked: typeof raw.pdfSourceLocked === 'boolean' ? raw.pdfSourceLocked : d.pdfSourceLocked,
    pattern: typeof raw.pattern === 'string' ? raw.pattern : d.pattern,
    blankWhenNull: typeof raw.blankWhenNull === 'boolean' ? raw.blankWhenNull : d.blankWhenNull,
    stretchWithOverflow: typeof raw.stretchWithOverflow === 'boolean' ? raw.stretchWithOverflow : d.stretchWithOverflow,
    evaluationTime: typeof raw.evaluationTime === 'string' ? raw.evaluationTime as TemplateElement['evaluationTime'] : d.evaluationTime,
    evaluationGroup: typeof raw.evaluationGroup === 'string' ? raw.evaluationGroup : d.evaluationGroup,
    textTruncate: typeof raw.textTruncate === 'string' ? raw.textTruncate as TemplateElement['textTruncate'] : d.textTruncate,
    lineWidth: typeof raw.lineWidth === 'number' ? raw.lineWidth : d.lineWidth,
    lineStyle: typeof raw.lineStyle === 'string' ? raw.lineStyle as TemplateElement['lineStyle'] : d.lineStyle,
    lineColor: typeof raw.lineColor === 'string' ? raw.lineColor : d.lineColor,
    radius,
    topLeftRadius,
    topRightRadius,
    bottomRightRadius,
    bottomLeftRadius,
    fill: rawFill !== '' ? rawFill : d.fill,
    shapeFillType,
    shapeComplexFill: raw.shapeComplexFill !== undefined && raw.shapeComplexFill !== null
      ? raw.shapeComplexFill as TemplateElement['shapeComplexFill']
      : null,
    shapeFillColor,
    shapeGradient: normalizeGradient(raw.shapeGradient as Record<string, unknown> | undefined, 'shapeGradient'),
    stroke: typeof raw.stroke === 'string' ? raw.stroke : d.stroke,
    strokeWidth: typeof raw.strokeWidth === 'number' ? raw.strokeWidth : d.strokeWidth,
    pathSubpaths: normalizePathSubpaths(raw.pathSubpaths),
    pathFillType: typeof raw.pathFillType === 'string' ? raw.pathFillType as TemplateElement['pathFillType'] : d.pathFillType,
    pathComplexFill: raw.pathComplexFill !== undefined && raw.pathComplexFill !== null ? raw.pathComplexFill as TemplateElement['pathComplexFill'] : null,
    pathFillColor: typeof raw.pathFillColor === 'string' ? raw.pathFillColor : d.pathFillColor,
    pathFillOpacity: typeof raw.pathFillOpacity === 'number' ? raw.pathFillOpacity : d.pathFillOpacity,
    pathGradient: normalizeGradient(raw.pathGradient as Record<string, unknown> | undefined, 'pathGradient'),
    pathStrokeOpacity: typeof raw.pathStrokeOpacity === 'number' ? raw.pathStrokeOpacity : d.pathStrokeOpacity,
    pathStrokeDash: Array.isArray(raw.pathStrokeDash) ? (raw.pathStrokeDash as unknown[]).filter(isNumber) : [],
    pathStrokeCap: typeof raw.pathStrokeCap === 'string' ? raw.pathStrokeCap as TemplateElement['pathStrokeCap'] : d.pathStrokeCap,
    pathStrokeJoin: typeof raw.pathStrokeJoin === 'string' ? raw.pathStrokeJoin as TemplateElement['pathStrokeJoin'] : d.pathStrokeJoin,
    source: typeof raw.source === 'string' ? raw.source : d.source,
    sourceExpression: typeof raw.sourceExpression === 'string' ? raw.sourceExpression : d.sourceExpression,
    sourceRect: normalizeImageSourceRect(raw.sourceRect)
      ?? normalizeImageSourceRect((raw.importedPdfRenderState as { image?: { sourceRect?: unknown } } | null | undefined)?.image?.sourceRect),
    scaleMode: typeof raw.scaleMode === 'string' ? raw.scaleMode as TemplateElement['scaleMode'] : d.scaleMode,
    imageHAlign: typeof raw.imageHAlign === 'string' ? raw.imageHAlign as TemplateElement['imageHAlign'] : d.imageHAlign,
    imageVAlign: typeof raw.imageVAlign === 'string' ? raw.imageVAlign as TemplateElement['imageVAlign'] : d.imageVAlign,
    onError: typeof raw.onError === 'string' ? raw.onError as TemplateElement['onError'] : d.onError,
    lazy: typeof raw.lazy === 'boolean' ? raw.lazy : d.lazy,
    lockAspectRatio: typeof raw.lockAspectRatio === 'boolean' ? raw.lockAspectRatio : d.lockAspectRatio,
    svgContent: typeof raw.svgContent === 'string' ? raw.svgContent : d.svgContent,
    barcodeType: typeof raw.barcodeType === 'string' ? raw.barcodeType : d.barcodeType,
    showText: typeof raw.showText === 'boolean' ? raw.showText : d.showText,
    errorCorrectionLevel: typeof raw.errorCorrectionLevel === 'string' ? raw.errorCorrectionLevel as TemplateElement['errorCorrectionLevel'] : d.errorCorrectionLevel,
    formula: typeof raw.formula === 'string' ? raw.formula : d.formula,
    mathFontFamily: typeof raw.mathFontFamily === 'string' ? raw.mathFontFamily : d.mathFontFamily,
    mathFontSize: typeof raw.mathFontSize === 'number' ? raw.mathFontSize : d.mathFontSize,
    mathColor: typeof raw.mathColor === 'string' ? raw.mathColor : d.mathColor,
    formFieldType: (['text', 'checkbox', 'radio', 'pushbutton', 'dropdown', 'listbox', 'signature'] as const).includes(raw.formFieldType as never) ? raw.formFieldType as TemplateElement['formFieldType'] : d.formFieldType,
    formFieldName: typeof raw.formFieldName === 'string' ? raw.formFieldName : d.formFieldName,
    formFieldValue: typeof raw.formFieldValue === 'string' ? raw.formFieldValue : d.formFieldValue,
    formFieldChecked: typeof raw.formFieldChecked === 'string' ? raw.formFieldChecked : d.formFieldChecked,
    formFieldExportValue: typeof raw.formFieldExportValue === 'string' ? raw.formFieldExportValue : d.formFieldExportValue,
    formFieldOptions: Array.isArray(raw.formFieldOptions)
      ? raw.formFieldOptions.filter((o: unknown): o is { value: string, label: string } =>
        typeof o === 'object' && o !== null && typeof (o as { value?: unknown }).value === 'string')
        .map((o) => ({ value: o.value, label: typeof o.label === 'string' ? o.label : o.value }))
      : [],
    formFieldEditable: typeof raw.formFieldEditable === 'boolean' ? raw.formFieldEditable : d.formFieldEditable,
    formFieldMultiSelect: typeof raw.formFieldMultiSelect === 'boolean' ? raw.formFieldMultiSelect : d.formFieldMultiSelect,
    formFieldCaption: typeof raw.formFieldCaption === 'string' ? raw.formFieldCaption : d.formFieldCaption,
    formFieldAction: typeof raw.formFieldAction === 'string' ? raw.formFieldAction : d.formFieldAction,
    formFieldMultiline: typeof raw.formFieldMultiline === 'boolean' ? raw.formFieldMultiline : d.formFieldMultiline,
    formFieldReadOnly: typeof raw.formFieldReadOnly === 'boolean' ? raw.formFieldReadOnly : d.formFieldReadOnly,
    formFieldRequired: typeof raw.formFieldRequired === 'boolean' ? raw.formFieldRequired : d.formFieldRequired,
    formFieldMaxLength: typeof raw.formFieldMaxLength === 'number' ? raw.formFieldMaxLength : d.formFieldMaxLength,
    formFieldBorderColor: typeof raw.formFieldBorderColor === 'string' ? raw.formFieldBorderColor : d.formFieldBorderColor,
    formFieldBackgroundColor: typeof raw.formFieldBackgroundColor === 'string' ? raw.formFieldBackgroundColor : d.formFieldBackgroundColor,
    breakType: typeof raw.breakType === 'string' ? raw.breakType as TemplateElement['breakType'] : d.breakType,
    templateExpression: typeof raw.templateExpression === 'string' ? raw.templateExpression : d.templateExpression,
    dataSourceExpression: typeof raw.dataSourceExpression === 'string' ? raw.dataSourceExpression : d.dataSourceExpression,
    tableAutoWidth: typeof raw.tableAutoWidth === 'boolean' ? raw.tableAutoWidth : typeof raw.autoWidth === 'boolean' ? raw.autoWidth : d.tableAutoWidth,
    tableColumns: Array.isArray(raw.tableColumns)
      ? (raw.tableColumns as Record<string, unknown>[]).map(normalizeTableColumn)
      : [],
    tableSection: typeof raw.tableSection === 'string' ? raw.tableSection as TableSectionKey : '',
    tableCellStyle: normalizeTableCellStyle(raw.tableCellStyle as Record<string, unknown> | undefined),
    colSpan: typeof raw.colSpan === 'number' && raw.colSpan > 0 ? raw.colSpan : 1,
    rowSpan: typeof raw.rowSpan === 'number' && raw.rowSpan > 0 ? raw.rowSpan : 1,
    crosstabRowGroups: Array.isArray(raw.crosstabRowGroups)
      ? (raw.crosstabRowGroups as Record<string, unknown>[]).map(normalizeCrosstabGroup)
      : [],
    crosstabColumnGroups: Array.isArray(raw.crosstabColumnGroups)
      ? (raw.crosstabColumnGroups as Record<string, unknown>[]).map(normalizeCrosstabGroup)
      : [],
    crosstabMeasures: Array.isArray(raw.crosstabMeasures)
      ? (raw.crosstabMeasures as Record<string, unknown>[]).map(normalizeCrosstabMeasure)
      : [],
    rowHeaderWidth: typeof raw.rowHeaderWidth === 'number' ? raw.rowHeaderWidth : d.rowHeaderWidth,
    columnHeaderHeight: typeof raw.columnHeaderHeight === 'number' ? raw.columnHeaderHeight : d.columnHeaderHeight,
    cellWidth: typeof raw.cellWidth === 'number' ? raw.cellWidth : d.cellWidth,
    cellHeight: typeof raw.cellHeight === 'number' ? raw.cellHeight : d.cellHeight,
    crosstabBorderColor: typeof raw.crosstabBorderColor === 'string' ? raw.crosstabBorderColor : d.crosstabBorderColor,
    crosstabBorderWidth: typeof raw.crosstabBorderWidth === 'number' ? raw.crosstabBorderWidth : d.crosstabBorderWidth,
    showSubtotals: typeof raw.showSubtotals === 'boolean' ? raw.showSubtotals : d.showSubtotals,
    showGrandTotal: typeof raw.showGrandTotal === 'boolean' ? raw.showGrandTotal : d.showGrandTotal,
    crosstabDataSourceExpression: typeof raw.crosstabDataSourceExpression === 'string' ? raw.crosstabDataSourceExpression : d.crosstabDataSourceExpression,
    fitParentHorizontal: typeof raw.fitParentHorizontal === 'boolean' ? raw.fitParentHorizontal : d.fitParentHorizontal,
    fitParentVertical: typeof raw.fitParentVertical === 'boolean' ? raw.fitParentVertical : d.fitParentVertical,
    children,
  }

  normalizeElementPaint(element)

  // Migrate old flat table properties to the new children tree format.
  if (kind === 'table' && element.children.length === 0) {
    const oldHeaderRows = Array.isArray(raw.tableHeaderRows)
      ? (raw.tableHeaderRows as Record<string, unknown>[]).map(normalizeTableRow)
      : []
    const oldDetailRows = Array.isArray(raw.tableDetailRows)
      ? (raw.tableDetailRows as Record<string, unknown>[]).map(normalizeTableRow)
      : []
    const oldFooterRows = Array.isArray(raw.tableFooterRows)
      ? (raw.tableFooterRows as Record<string, unknown>[]).map(normalizeTableRow)
      : []
    element.children = migrateTableToChildren(element.id, element.tableColumns, oldHeaderRows, oldDetailRows, oldFooterRows)
    element.tableColumns = [] // Column definitions have moved to the column frame.
  }

  return element
}

/** Converts the old table format to a children tree. */
function migrateTableToChildren(
  tableId: string, columns: TableColumn[], headerRows: TableRow[], detailRows: TableRow[], footerRows: TableRow[]
): TemplateElement[] {
  const columnFrame = createDefaultElement(tableId + '_cf', 'tableColumnFrame', 0, 0, 0, 0)
  columnFrame.tableColumns = columns
  columnFrame.children = headerRows.map(function (row, ri) {
    const rowEl = createDefaultElement(tableId + '_hr' + ri, 'tableRow', 0, 0, 0, row.height)
    rowEl.children = row.cells.map(function (cell, ci) {
      const colEl = createDefaultElement(tableId + '_hc' + ri + '_' + ci, 'tableColumn', 0, 0, 0, 0)
      colEl.expression = cell.expression
      colEl.colSpan = cell.colSpan
      colEl.rowSpan = cell.rowSpan
      colEl.tableCellStyle = cell.style
      return colEl
    })
    return rowEl
  })

  function buildRowFrame(section: TableSectionKey, rows: TableRow[], prefix: string): TemplateElement {
    const frame = createDefaultElement(tableId + '_' + prefix + 'f', 'tableRowFrame', 0, 0, 0, 0)
    frame.tableSection = section
    frame.children = rows.map(function (row, ri) {
      const rowEl = createDefaultElement(tableId + '_' + prefix + 'r' + ri, 'tableRow', 0, 0, 0, row.height)
      rowEl.children = row.cells.map(function (cell, ci) {
        const cellEl = createDefaultElement(tableId + '_' + prefix + 'c' + ri + '_' + ci, 'tableCell', 0, 0, 0, 0)
        cellEl.expression = cell.expression
        cellEl.colSpan = cell.colSpan
        cellEl.rowSpan = cell.rowSpan
        cellEl.tableCellStyle = cell.style
        return cellEl
      })
      return rowEl
    })
    return frame
  }

  return [columnFrame, buildRowFrame('detail', detailRows, 'd'), buildRowFrame('footer', footerRows, 'ft')]
}

function normalizeBand(raw: Record<string, unknown>, index: number, usedIds: Set<string>): Band {
  const elements = Array.isArray(raw.elements)
    ? (raw.elements as Record<string, unknown>[]).map(normalizeElement)
    : []
  let id = typeof raw.id === 'string' && raw.id !== '' ? raw.id : 'band_' + index
  while (usedIds.has(id)) id = id + '_'
  usedIds.add(id)
  const bandParagraph = normalizeParagraphDef(raw.paragraph)
  return {
    id,
    type: typeof raw.type === 'string' ? raw.type as BandType : 'detail',
    groupName: typeof raw.groupName === 'string' && raw.groupName !== '' ? raw.groupName : undefined,
    height: typeof raw.height === 'number' ? raw.height : 0,
    startNewPage: typeof raw.startNewPage === 'boolean' ? raw.startNewPage : false,
    splitType: typeof raw.splitType === 'string' ? raw.splitType as Band['splitType'] : 'Stretch',
    ...(raw.keepWithNext === true ? { keepWithNext: true } : {}),
    ...(bandParagraph !== null ? { paragraph: bandParagraph } : {}),
    elements,
    printWhenExpression: typeof raw.printWhenExpression === 'string' ? raw.printWhenExpression : '',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
  }
}

function assignUniqueElementIds(bands: Band[]): Band[] {
  const reservedIds = new Set<string>()

  function reserveExistingIds(elements: TemplateElement[]): void {
    for (let i = 0; i < elements.length; i++) {
      const element = elements[i]!
      if (element.id.trim() !== '') reservedIds.add(element.id)
      reserveExistingIds(element.children)
    }
  }

  for (let i = 0; i < bands.length; i++) reserveExistingIds(bands[i]!.elements)

  const assignedIds = new Set<string>()
  let nextGeneratedId = 1

  function allocateId(): string {
    let id = `el_${nextGeneratedId++}`
    while (reservedIds.has(id) || assignedIds.has(id)) id = `el_${nextGeneratedId++}`
    return id
  }

  function assignElements(elements: TemplateElement[]): TemplateElement[] {
    return elements.map(function (element) {
      const keepExisting = element.id.trim() !== '' && !assignedIds.has(element.id)
      const id = keepExisting ? element.id : allocateId()
      assignedIds.add(id)
      const children = assignElements(element.children)
      return { ...element, id, children }
    })
  }

  return bands.map(function (band) {
    return { ...band, elements: assignElements(band.elements) }
  })
}

function normalizeGroup(raw: Record<string, unknown>, index: number): ReportGroup {
  return {
    name: typeof raw.name === 'string' && raw.name !== '' ? raw.name : 'Group' + (index + 1),
    expression: typeof raw.expression === 'string' ? raw.expression : '',
    startNewPage: typeof raw.startNewPage === 'boolean' ? raw.startNewPage : false,
    startNewColumn: typeof raw.startNewColumn === 'boolean' ? raw.startNewColumn : false,
    reprintHeaderOnEachPage: typeof raw.reprintHeaderOnEachPage === 'boolean' ? raw.reprintHeaderOnEachPage : false,
    resetPageNumber: typeof raw.resetPageNumber === 'boolean' ? raw.resetPageNumber : false,
    keepTogether: typeof raw.keepTogether === 'boolean' ? raw.keepTogether : false,
    minHeightToStartNewPage: typeof raw.minHeightToStartNewPage === 'number' ? raw.minHeightToStartNewPage : 0,
    footerPosition: typeof raw.footerPosition === 'string' ? raw.footerPosition as ReportGroup['footerPosition'] : 'normal',
  }
}

/**
* Reconcile groupHeader/groupFooter bands with group definitions.
* Create and attach a group for group bands without groupName for old-format compatibility.
* Create a missing group when a band references a non-existent group name.
*/
function reconcileGroups(bands: Band[], groups: ReportGroup[]): { bands: Band[], groups: ReportGroup[] } {
  const groupByName = new Map<string, ReportGroup>()
  for (const group of groups) groupByName.set(group.name, group)

  const resultGroups = groups.slice()
  let defaultGroupName: string | undefined
  const resultBands = bands.map(function (band) {
    if (band.type !== 'groupHeader' && band.type !== 'groupFooter') return band
    if (band.groupName !== undefined) {
      if (!groupByName.has(band.groupName)) {
        const created: ReportGroup = {
          name: band.groupName,
          expression: '',
          startNewPage: false,
          startNewColumn: false,
          reprintHeaderOnEachPage: false,
          resetPageNumber: false,
          keepTogether: false,
          minHeightToStartNewPage: 0,
          footerPosition: 'normal',
        }
        groupByName.set(created.name, created)
        resultGroups.push(created)
      }
      return band
    }
    // Missing groupName in the old format; attach to the default group.
    if (defaultGroupName === undefined) {
      let n = 1
      while (groupByName.has('Group' + n)) n++
      defaultGroupName = 'Group' + n
      const created: ReportGroup = {
        name: defaultGroupName,
        expression: '',
        startNewPage: false,
        startNewColumn: false,
        reprintHeaderOnEachPage: false,
        resetPageNumber: false,
        keepTogether: false,
        minHeightToStartNewPage: 0,
        footerPosition: 'normal',
      }
      groupByName.set(created.name, created)
      resultGroups.push(created)
    }
    return { ...band, groupName: defaultGroupName }
  })
  return { bands: resultBands, groups: resultGroups }
}

function hasExplicitBandStartNewPage(rawBands: Record<string, unknown>[], bandType: BandType): boolean {
  for (let i = 0; i < rawBands.length; i++) {
    const rawBand = rawBands[i]!
    if (rawBand.type !== bandType) continue
    return typeof rawBand.startNewPage === 'boolean'
  }
  return false
}

export function syncLegacyReportFlags(template: ReportDocument): ReportDocument {
  const titleBand = template.bands.find(function (band) { return band.type === 'title' })
  const summaryBand = template.bands.find(function (band) { return band.type === 'summary' })
  return {
    ...template,
    titleNewPage: titleBand?.startNewPage ?? false,
    summaryNewPage: summaryBand?.startNewPage ?? false,
  }
}

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10]

export function checkReportDocument(raw: ReportDocument): void {
  if (!Array.isArray(raw?.bands)) throw new TypeError('Expected an editable report document')
  if (raw.reportVersion !== undefined && raw.reportVersion !== 1) throw new Error('Unsupported report version')
  const guide = raw.underlay
  if (guide !== undefined && (!guide || !validUnderlayGeometry(guide) ||
      !(guide.image instanceof Uint8Array) || !pngSignature.every((byte, i) => byte === guide.image[i]))) {
    throw new Error('Invalid report underlay')
  }
}

export function normalizeTemplate(raw: ReportDocument): ReportDocument {
  checkReportDocument(raw)
  const ps = raw.pageSettings ?? {} as Record<string, unknown>
  const rawBands = raw.bands as unknown as Record<string, unknown>[]
  const usedIds = new Set<string>()
  const normalizedBands = rawBands.map(function (rawBand, i) { return normalizeBand(rawBand, i, usedIds) })
  const bands = assignUniqueElementIds(normalizedBands)
  const rawGroups = Array.isArray(raw.groups)
    ? raw.groups as unknown as Record<string, unknown>[]
    : []
  const normalizedGroups = rawGroups.map(normalizeGroup)
  const pageSettings: PageSettings = {
    size: ps.size ?? 'A4',
    width: ps.width ?? 595,
    height: ps.height ?? 842,
    marginTop: ps.marginTop ?? 20,
    marginBottom: ps.marginBottom ?? 20,
    marginLeft: ps.marginLeft ?? 20,
    marginRight: ps.marginRight ?? 20,
    orientation: ps.orientation ?? 'portrait',
    columnCount: ps.columnCount ?? 1,
    columnWidth: ps.columnWidth ?? 0,
    columnSpacing: ps.columnSpacing ?? 0,
    columnPrintOrder: ps.columnPrintOrder ?? 'vertical',
    transparencyGroup: ps.transparencyGroup as PageTransparencyGroupDef | undefined,
  }
  const availableBands = addMissingInitiallyDisabledBands(bands, pageSettings, usedIds)
  const startNewPageAdjusted = availableBands.map(function (band) {
    if (band.type === 'title' && !hasExplicitBandStartNewPage(rawBands, 'title') && raw.titleNewPage === true) {
      return { ...band, startNewPage: true }
    }
    if (band.type === 'summary' && !hasExplicitBandStartNewPage(rawBands, 'summary') && raw.summaryNewPage === true) {
      return { ...band, startNewPage: true }
    }
    return band
  })
  const reconciled = reconcileGroups(startNewPageAdjusted, normalizedGroups)
  const rawReflow = raw.reflow as { maxPasses?: unknown } | undefined
  const normalizedReflow = rawReflow !== undefined && rawReflow !== null && typeof rawReflow === 'object'
    ? (typeof rawReflow.maxPasses === 'number' && Number.isInteger(rawReflow.maxPasses) && rawReflow.maxPasses > 0
      ? { maxPasses: rawReflow.maxPasses }
      : {})
    : undefined
  return syncLegacyReportFlags({
    ...raw,
    layoutMode: raw.layoutMode === 'flow' ? 'flow' : undefined,
    reflow: raw.layoutMode === 'flow' ? normalizedReflow : undefined,
    pageSettings,
    titleNewPage: raw.titleNewPage ?? false,
    summaryNewPage: raw.summaryNewPage ?? false,
    summaryWithPageHeaderAndFooter: raw.summaryWithPageHeaderAndFooter ?? false,
    testDataPath: raw.testDataPath ?? '',
    bands: reconciled.bands,
    groups: reconciled.groups,
  })
}

// Default A4 template.
export function createDefaultTemplate(name: string): ReportDocument {
  const pageSettings: PageSettings = {
    size: 'A4',
    // A4 in points; 1 pt = 1/72 inch.
    width: 595,
    height: 842,
    marginTop: 20,
    marginBottom: 20,
    marginLeft: 20,
    marginRight: 20,
    orientation: 'portrait',
    columnCount: 1,
    columnWidth: 555,
    columnSpacing: 0,
    columnPrintOrder: 'vertical'
  }
  const bands: Band[] = [
    { id: 'band_title', type: 'title', height: 79, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_pageHeader', type: 'pageHeader', height: 35, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_columnHeader', type: 'columnHeader', height: 61, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_detail', type: 'detail', height: 125, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_columnFooter', type: 'columnFooter', height: 45, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_pageFooter', type: 'pageFooter', height: 54, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
    { id: 'band_summary', type: 'summary', height: 42, startNewPage: false, splitType: 'Stretch', elements: [], printWhenExpression: '', enabled: true },
  ]
  const usedIds = new Set<string>()
  for (let i = 0; i < bands.length; i++) usedIds.add(bands[i]!.id)
  return {
    name,
    pageSettings,
    titleNewPage: false,
    summaryNewPage: false,
    summaryWithPageHeaderAndFooter: false,
    testDataPath: '',
    bands: addMissingInitiallyDisabledBands(bands, pageSettings, usedIds),
    groups: []
  }
}
