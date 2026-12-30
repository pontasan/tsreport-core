// Compile against the package exports after declaration emit.
import type { PdfByteSource, PdfParseOptions, ImportedCollection, PdfCollection, PdfCollectionView } from 'tsreport-core'
import type { PdfImporter } from 'tsreport-core/node'
import type { PdfBackendOptions } from 'tsreport-core/browser'
import type {} from 'tsreport-core/pdf-image-worker'
import { createReport, createReportBook, type DataSource, type ReportTemplate } from 'tsreport-core'
import { createReportFromFile } from 'tsreport-core/node'
import type { RectangleDef, EllipseDef, PathDef, TableCellStyleDef } from 'tsreport-core'

const bounds = { x: 0, y: 0, width: 10, height: 10 }
const noPaint = { fill: null, stroke: null }
const rectangle: RectangleDef = { type: 'rectangle', ...bounds, ...noPaint }
const ellipse: EllipseDef = { type: 'ellipse', ...bounds, ...noPaint }
const path: PathDef = { type: 'path', d: 'M0 0 L10 10', ...bounds, ...noPaint }
const backgrounds: TableCellStyleDef[] = [{}, { backcolor: null }, { backcolor: '#fff' }]
// @ts-expect-error Omit the property to inherit the fill.
const invalidFill: RectangleDef = { ...rectangle, fill: undefined }
// @ts-expect-error Omit the property to inherit the stroke.
const invalidStroke: RectangleDef = { ...rectangle, stroke: undefined }
// @ts-expect-error Omit the property to inherit the column background.
const invalidBackground: TableCellStyleDef = { backcolor: undefined }

const structural: PdfParseOptions = { validationMode: 'structural' }
const strict: PdfParseOptions = { validationMode: 'strict' }

declare const fileSource: PdfByteSource
const importSource: Parameters<typeof PdfImporter.open>[0] = fileSource
declare const reader: PdfImporter
const closeImporter: () => void = reader.close
const imported = reader.importCollection()
if (imported) {
  const collection: PdfCollection = imported
  const options: PdfBackendOptions = { fonts: {}, collection: imported }
  const view: PdfCollectionView | undefined = collection.view
}

const withoutView: ImportedCollection = { schema: [], images: {} }
const withView: ImportedCollection = { ...withoutView, view: 'T' }
// @ts-expect-error An omitted view is valid, an explicit undefined is not.
const invalid: ImportedCollection = { ...withView, view: undefined }

declare const template: ReportTemplate
const data: DataSource = { rows: [{}] }
createReport(template, data)
createReportFromFile('report.json', data)
createReportBook([{ template, data }])
createReport(template, { rows: [{}], images: {} })

interface AppData extends DataSource {
  reportId: number
}
declare const appData: AppData
createReport(template, appData)
createReportFromFile('report.json', appData)
createReportBook([{ template, data: appData }, { template, data: { rows: [{}], images: {} } }])

import { inferGridMaster, type GridRule, layoutGrid, renderGrid, type GridOptions, type GridPage } from 'tsreport-core'
const rules: GridRule[] = [0, 40, 80].map(y => ({ x: 0, y, width: 50 }))
layoutGrid(['item'], { master: inferGridMaster(rules, { width: 50, height: 80 }, 0) })
const named = layoutGrid(['a'], {
  master: { width: 50, height: 80, rows: 1, columns: 1 },
  namedMasters: { chart: (n, side, opening) => ({ width: opening ? 60 : 50, height: n + 80, rows: 1, columns: side === 'left' ? 1 : 2 }) },
  item: () => ({ masterName: 'chart', breakBefore: 'verso', columnSpan: 'all', rowSpan: 'all' }),
})
const resolvedColumns: number = named[1]!.items[0]!.columnSpan
const chosen: string | undefined = named[0]?.masterName
const grid: GridOptions<{ label: string }> = {
  pagination: 'compact',
  pagePenalty: (page, isLast) => isLast && page.items[0]!.record.label === 'Title' ? 1 : 0,
  item: r => ({ minWidth: r.label.length * 6, trackLabels: [r.label] as const }),
  measureHeight: (record, width) => Math.ceil(record.label.length * 10 / width) * 12,
  master: (number, side) => ({ width: 200, height: 250, rows: number === 1 ? 3 : 4,
    columns: 2, columnWeights: [2, 1], rowWeights: number === 1 ? [1, 2, 1] : [1, 1, 2, 2], margins: { left: side === 'left' ? 8 : 12 } }),
}
const sheets: GridPage<{ label: string }>[] = layoutGrid([{ label: 'Title' }], grid)
renderGrid(sheets, {
  content: cell => [{ type: 'text', text: cell.record.label, x: 0, y: 0,
    fontId: 'body', fontSize: 10, color: '#000000' }],
})

import { buildSubjectIndex, type IndexMarker, type SubjectIndexEntry } from 'tsreport-core'
const markers: IndexMarker[] = sheets.flatMap(page =>
  page.items.map(cell => ({ path: [cell.record.label], reference: page.number })))
const topics: SubjectIndexEntry[] = buildSubjectIndex(markers, { mergeConsecutive: true })
void topics

import { layoutStack, type StackLayout, type StackOptions, type StackItem } from 'tsreport-core'
const boxes: StackItem[] = [{ width: 80, height: 12, baseline: 9, marginBefore: 'auto', marginAfter: 2 }]
const stackOptions: StackOptions = { width: 160, align: 'baseline', wrap: true }
const stackPlan: StackLayout = layoutStack(boxes, stackOptions)
void stackPlan

import { layoutFrames, renderFrames, type FrameOptions, type FramePage } from 'tsreport-core'
const frameOptions: FrameOptions<number> = {
  item: () => ({ breakBefore: 'recto' }),
  columnFill: 'balance-all',
  master: { width: 100, height: 80, frames: [{ x: 1, y: 3, width: 40, height: 70 }] },
  measureHeight: h => h,
}
const framePages: FramePage<number>[] = layoutFrames([12, 19], frameOptions)
renderFrames(framePages, { content: ({ record }) => [{ type: 'rect', width: 8, height: record, x: 0, y: 0 }] })

const selectedRegion: import('tsreport-core').ImageDef = {
  type: 'image', source: 'art', scaleMode: 'cover', x: 0, y: 0, width: 48, height: 24,
  sourceRect: { x: 0.25, y: 0, width: 0.5, height: 1 }, rotation: 90,
}
void selectedRegion

import { layoutTableBands, type TableBandOptions, type TableBand, type BandColumn, type BandCell } from 'tsreport-core'
const grouping: BandColumn<string> = { width: 8, columnSpan: () => 1, merge: (a, b) => a === b }
const bandOptions: TableBandOptions<string> = { columns: [grouping], rowHeight: 5, rowSizing: 'uniform' }
const rowBands: TableBand<string>[] = layoutTableBands(['A', 'A'], bandOptions)
const firstCell: BandCell<string> = rowBands[0]!.cells[0]!
const firstColumnCount: number = firstCell.columnSpan
void firstCell

import { layoutSpreads, renderSpreads, type SpreadOptions, type SpreadMaster, type SpreadPage,
  type SpreadItem, type SpreadPlacement, type SpreadRenderer } from 'tsreport-core'
const facingMaster: SpreadMaster = { width: 48, height: 72, columns: [{ x: 6, width: 84 }] }
const facingOptions: SpreadOptions<number> = {
  master: facingMaster, item: (): SpreadItem => ({ column: 0 }), measureHeight: n => n,
}
const facing: SpreadPage<number>[] = layoutSpreads([20], facingOptions)
const facingRenderer: SpreadRenderer<number> = {
  content: (p: SpreadPlacement<number>) => [{ type: 'rect', x: 0, y: 0, width: p.fullWidth, height: p.height }],
}
renderSpreads(facing, facingRenderer)

import { layoutMatrix, renderMatrix, type MatrixMaster, type MatrixTrack, type MatrixHeaderLevel, type MatrixHeader, type MatrixEntry, type MatrixCell,
  type MatrixPlacement, type MatrixOptions, type MatrixPage, type MatrixRenderer } from 'tsreport-core'
const matrixMaster: MatrixMaster = { width: 80, height: 90 }
const headerLevels: MatrixHeaderLevel<number>[] = [{ group: key => key, keepTogether: true }]
const matrixOptions: MatrixOptions<string, string, number> = {
  master: matrixMaster, repeatStub: false, repeatHeading: true, rowPacking: 'space-between', columnPacking: 'center', columnHeaders: headerLevels, rows: ['A'], columns: [1], rowKey: s => s, columnKey: () => 1,
  columnWidth: 20, columnGap: 4, rowGap: 2, rowHeight: (_, cells: readonly MatrixCell<string, string, number>[]) => cells.length * 10,
}
const matrixSheets: MatrixPage<string, string, number>[] = layoutMatrix(['A'], matrixOptions)
const matrixFromRecords: MatrixPage<string, string, number>[] = layoutMatrix(['A'], {
  ...matrixOptions, rowPacking: 'stretch', columnPacking: 'stretch', rows: 'auto', columns: (a, b) => b - a,
})
const matrixGroup: MatrixHeader<number> = matrixSheets[0]!.columnHeaders[0]!
const matrixHeader: MatrixTrack<number> = matrixSheets[0]!.columns[0]!
const matrixRenderer: MatrixRenderer<string, string, number> = {
  content: (p: MatrixPlacement<string, string, number>) => p.entries.map((e: MatrixEntry<string>) =>
    ({ type: 'rect', x: e.index, y: 0, width: matrixHeader.size, height: p.height })),
}
renderMatrix(matrixSheets, matrixRenderer)

import {
  createDxf,
  dxfRecords,
  dxfBounds,
  renderDxfToPage,
  renderDxfToDocument,
  dxfToPdf,
  dxfToSvg,
  pdfToDxf,
  renderToDxf,
  DxfBackend,
  readDxfSlide,
  writeDxfSlide,
  dxfAciHex,
  dxfJulianToDate,
  type DxfDocument,
  type DxfEntity,
  type DxfRenderOptions,
  type DxfConvertOptions,
} from 'tsreport-core'
import { writeDxf } from 'tsreport-core/browser'
import { readDxf } from 'tsreport-core/node'
const dxfLine: DxfEntity = { type: 'LINE', start: [0, 0], end: [1, 2, 3] }
const drawing: DxfDocument = createDxf({ entities: [dxfLine], version: 'AC1032' })
dxfRecords(readDxf(writeDxf(drawing, { format: 'binary' })))
const dxfRenderOpts: DxfRenderOptions = { space: 'model', plotMode: true }
const dxfPage = renderDxfToPage(drawing, dxfRenderOpts)
const dxfDocOut = renderDxfToDocument(drawing)
const dxfPdfBytes: Uint8Array = dxfToPdf(drawing)
const dxfSvgStr: string = dxfToSvg(drawing)
const dxfConvOpts: DxfConvertOptions = { units: 'mm', multiPage: 'layouts' }
const roundTrippedDxf: DxfDocument = pdfToDxf(dxfPdfBytes, dxfConvOpts)
const renderedDxf: DxfDocument = renderToDxf(dxfDocOut, dxfConvOpts)
const dxfBackend = new DxfBackend(dxfConvOpts)
const slideBytes: Uint8Array = writeDxfSlide({ level: 2, width: 320, height: 200, aspectRatio: 1.6, records: [] })
void [dxfBounds(roundTrippedDxf), renderedDxf, dxfBackend, readDxfSlide(slideBytes), dxfAciHex(1), dxfJulianToDate(2440588), dxfPage, dxfSvgStr]
// @ts-expect-error A line requires an endpoint.
createDxf({ entities: [{ type: 'LINE', start: [1, 2] }] })

import {
  createStep,
  extractStepModel,
  renderStepToPage,
  encodeStepToU3d,
  stepFromPdf3DScene,
  decodeU3dScene,
  type StepDocument,
  type StepShapeDef,
  type StepModel,
} from 'tsreport-core'
import { writeStep } from 'tsreport-core/browser'
import { readStep } from 'tsreport-core/node'
const stepBox: StepShapeDef = { type: 'box', width: 20, depth: 15, height: 10, color: [0.2, 0.5, 0.8] }
const stepDoc: StepDocument = createStep({ schema: 'AP242', units: 'mm', shapes: [stepBox] })
const stepModel: StepModel = extractStepModel(readStep(writeStep(stepDoc, { format: 'stpz' })))
renderStepToPage(stepModel, { view: 'isometric', style: 'shaded-edges' })
stepFromPdf3DScene(decodeU3dScene(encodeStepToU3d(stepModel)))
// @ts-expect-error A box shape requires height.
createStep({ shapes: [{ type: 'box', width: 10, depth: 10 }] })

import { importPdfFilePages, type PdfBatchOptions } from 'tsreport-core/pdf-batch'
const batchOptions: PdfBatchOptions = { concurrency: 2, memoryBudgetMiB: 3072 }
const batch: Promise<number> = importPdfFilePages('input.pdf', batchOptions, (page, index, count) => {
  const result: number[] = [page.width, index, count]
  void result
})
void batch

import { composePages, compositionMarks, extractCompositionPage, inferPageSection, paginateSection, paginateComposition,
  type PageAnalysis, type PageComposition } from 'tsreport-core'
declare const analysis: PageAnalysis
declare const book: PageComposition
const original = reader.importPage(0, { compositionText: true })
const marks = compositionMarks(original)
const observed = extractCompositionPage(original, analysis, 'sample')
const proposal = inferPageSection([observed], 'cards', 1)
paginateSection(proposal.pattern, proposal.section.records)
paginateComposition(book)
composePages(book, 'body')

import {
  reportModel, compileReportDocument, openReportDocument, saveReportDocument,
  openComposition, saveComposition, composeProject, emptyLayout, type ReportDocument,
} from 'tsreport-core'
const source: ReportDocument = reportModel.createDefaultTemplate('sample')
const restored: ReportDocument = openReportDocument(saveReportDocument(source))
const compiled: ReportTemplate = compileReportDocument(restored)
createReport(restored, data)
createReport(compiled, data)
createReportBook([{ template: restored, data }, { template: compiled, data }])
const publication = emptyLayout(200, 300, 2, 3)
publication.templates = { pattern1: { detail: restored } }
openComposition(saveComposition(publication)).then(project => composeProject(project, 'body', undefined, () => ({ template: restored, data })))

import { compositionAreas, setCompositionAreas, areaDataSource, type CompositionArea, type AreaSource } from 'tsreport-core'
const baseArea = compositionAreas(publication, 'pattern1')[0]!
const continuation: AreaSource = { type: 'continue', from: baseArea.id }
const secondArea: CompositionArea = { ...baseArea, id: 'B', source: continuation }
areaDataSource(setCompositionAreas(publication, 'pattern1', [baseArea, secondArea]).data, 0, 'B')

import { insertCompositionSection } from 'tsreport-core'
insertCompositionSection(publication, 0, { columns: 3, rows: 3, start: 'after', gap: 8 }, data)

import { pageLayoutFromComposition, savePageLayout, openPageLayout, composePageLayout, type PageLayoutProject } from 'tsreport-core'
const parentLayout: PageLayoutProject = pageLayoutFromComposition(publication)
void openPageLayout(savePageLayout(parentLayout))
void composePageLayout(parentLayout, 'body')

import { pageLayoutFromReports, compositionImageStats, type CompositionImageStat, type PageExtraction } from 'tsreport-core'
const linkedBook: PageLayoutProject = pageLayoutFromReports([{ workspace: 'samples', path: 'cover.report' }])
void openPageLayout(savePageLayout(linkedBook))
const imageStats: (sheet: PageExtraction) => CompositionImageStat[] = compositionImageStats
void imageStats

import { layoutInspection, layoutComposition, preflight, canSharePatterns, planPatternSharing, planRevision } from 'tsreport-core'
const renderedBook = await composePageLayout(parentLayout, 'body')
const inspection = layoutInspection(renderedBook.pages, layoutComposition(parentLayout).data.sections)
preflight(renderedBook.document, { placements: inspection.placements })
if (canSharePatterns(parentLayout)) {
  const candidates = await planPatternSharing(parentLayout, { tolerance: 1, sizeTolerance: 2 })
  candidates.apply(new Set(candidates.matches.map(match => match.source)))
}
const revisions = planRevision(parentLayout, [], { datasets: ['data1'], fields: ['id'], batch: 'first' })
revisions.apply(revisions.changes.map(() => 'defer'))
