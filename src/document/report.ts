import { parseTemplateJson, stringifyTemplateJson } from './json.js'
import { compileReportDocument } from './compile.js'
import { checkReportDocument, normalizeTemplate, type ReportDocument } from './model.js'
import type { ReportTemplate } from '../types/template.js'

export function saveReportDocument(document: ReportDocument, space?: number): string {
  checkReportDocument(document)
  return stringifyTemplateJson({ ...document, reportVersion: 1 }, space)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isReportDocument(value: unknown): value is ReportDocument {
  return record(value) && Array.isArray(value.bands)
}

export function openReportDocument(json: string): ReportDocument {
  return normalizeTemplate(parseTemplateJson(json) as ReportDocument)
}

function isNativeTemplate(value: unknown): value is ReportTemplate {
  return record(value) && record(value.page) && record(value.bands)
}

export function isReportInput(value: unknown): boolean {
  return isReportDocument(value) || isNativeTemplate(value)
}

/** Read stored editable documents and native layout templates, including tag snapshots. */
export function resolveReportTemplate(source: unknown): ReportTemplate {
  if (isReportDocument(source)) return compileReportDocument(normalizeTemplate(source))
  if (isNativeTemplate(source)) return source
  throw new TypeError('Invalid report template')
}

export function readReportTemplate(json: string): ReportTemplate {
  return resolveReportTemplate(parseTemplateJson(json))
}
