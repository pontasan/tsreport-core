// Compile against the package exports after declaration emit.
import type { ImportedCollection, PdfCollection, PdfCollectionView } from 'tsreport-core'
import type { PdfImporter } from 'tsreport-core/node'
import type { PdfBackendOptions } from 'tsreport-core/browser'
import type {} from 'tsreport-core/pdf-image-worker'
import { createReport, createReportBook, type DataSource, type ReportTemplate } from 'tsreport-core'
import { createReportFromFile } from 'tsreport-core/node'

declare const reader: PdfImporter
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
