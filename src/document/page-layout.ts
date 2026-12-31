import { evaluateScopedExpression } from '../expression-language.js'
import { compileReportDocument } from './compile.js'
import { layoutInput, measurementReports, ruleReports } from '../layout/layout-flow.js'
import { layoutGrid } from '../layout/grid.js'
import { layoutRows } from './layout-data.js'
import { catalogLocations, measureCatalog, type CatalogRules } from '../layout/catalog.js'
import { validateListingIds, storeRevisionRows, revisionRecords as records } from './revision.js'
import { assembleReportBook, measurePart, renderPart, type CreateReportOptions, type FontMap, type ReportBookInput } from '../layout/engine.js'
import { compositionPart, paginateComposition, positionPattern, type PageComposition, type PagePattern, type PageRecord, type PageSection, type CompositionPage } from '../layout/composition.js'
import { checkReportDocument, normalizeTemplate, validUnderlayGeometry, withoutReportUnderlay, type DesignUnderlay, type ReportDocument } from './model.js'
import { materializeComposition, readComposition, type AreaTemplates, type CompositionProject, type PatternTemplates, type ReportReference } from './composition.js'
import { hasIndependentEdges, layoutArchiveParts, packLayoutParts, readLayoutArchive } from './layout-archive.js'
import { stringifyTemplateJson } from './json.js'
import type { DataSource, ReportTemplate } from '../types/template.js'

export type LayoutReportBinding = {
  detail?: string
  heading?: string
  replaced?: AreaTemplates['replaced']
}

export type LayoutPattern = PagePattern & {
  reports?: LayoutReportBinding & { areas?: Record<string, LayoutReportBinding> }
}

export type LayoutPatternSection = {
  offset?: PageSection['offset']
  rules?: CatalogRules
  id: string
  kind: 'pattern'
  patternId: string
  dataKey: string
  areaDataKeys?: Record<string, string>
  start?: 'after' | 'page'
  gap?: number
  furniture: PageRecord[]
}

export type LayoutReportSection = { id: string; kind: 'report'; reportId: string; dataKey?: string }
export type LayoutSection = LayoutPatternSection | LayoutReportSection

/** The section sequence, never the physical page index, owns document order. */
export type LayoutResources = {
  images: Record<string, Uint8Array | string | null>
  subreports: Record<string, { template: ReportTemplate; fontIds: string[] } | null>
}
export type LayoutSnapshot = LayoutResources & {
  /** Retained only for restoring the live workspace links when editing resumes. */
  dataFiles?: Record<string, ReportReference>
  reports: Record<string, { file: ReportReference; template: ReportDocument; data: DataSource; workingDirectory?: string }>
}

export interface PageLayout {
  /** Workspace JSON sources keyed by dataset, resolved by the host editor. */
  dataFiles?: Record<string, ReportReference>
  snapshot?: LayoutSnapshot
  version: 2 | 3
  /** Resource bases for editable reports copied from files. */
  reportOrigins?: Record<string, ReportReference>
  reports: Record<string, ReportDocument | ReportReference>
  patterns: Record<string, LayoutPattern>
  sections: LayoutSection[]
}

export type LayoutDataSource = DataSource & { recordMetadata?: Omit<PageRecord, 'values'>[] }
export type LayoutDatasets = Record<string, PageRecord[] | LayoutDataSource>
/** Design-only PNG stored separately from printable page resources. Coordinates are in points. */
export interface LayoutUnderlay extends DesignUnderlay<Blob> {
  sectionId: string
}

export interface PageLayoutProject<Audit = unknown> {
  layout: PageLayout
  datasets: LayoutDatasets
  assets: Blob[]
  underlays?: LayoutUnderlay[]
  audit: Audit[]
  /** Physical anchors exist only in imported first-generation archives. */
  legacyInsertion?: CompositionProject['insertion']
}

export type ResolvedLayoutReport = { template: ReportDocument; data: DataSource; options?: CreateReportOptions }
export type LayoutReportResolver = (file: ReportReference) => ResolvedLayoutReport | Promise<ResolvedLayoutReport>
export type ResolvedLayoutReports = Record<string, ResolvedLayoutReport>

function same(a: unknown, b: unknown) {
  return a === b || stringifyTemplateJson(a) === stringifyTemplateJson(b)
}

function lookup<T>(map: Record<string, T>, id: string, kind: string): T {
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(map, id)) throw new Error('Unknown ' + kind + ': ' + id)
  return map[id]!
}

function nextId(prefix: string, used: Set<string>) {
  let index = used.size + 1
  while (used.has(prefix + index)) index++
  const id = prefix + index
  used.add(id)
  return id
}

function dataSource(data: LayoutDatasets, key: string): DataSource {
  const source = lookup(data, key, 'dataset')
  return Array.isArray(source) ? { rows: source.map(row => row.values) } : source
}

function patternSection(section: LayoutPatternSection, datasets: LayoutDatasets): PageSection {
  const result: PageSection = {
    sectionId: section.id, pattern: section.patternId, records: records(datasets, section.dataKey), furniture: section.furniture,
  }
  if (section.offset) result.offset = section.offset
  if (section.rules) result.rules = section.rules
  if (section.start !== undefined) result.start = section.start
  if (section.gap !== undefined) result.gap = section.gap
  if (section.areaDataKeys) {
    result.areaRecords = Object.fromEntries(Object.entries(section.areaDataKeys).map(([id, key]) => [id, records(datasets, key)]))
  }
  return result
}

function checkBindings(layout: PageLayout, binding: LayoutReportBinding) {
  for (const id of [binding.detail, binding.heading]) {
    if (id !== undefined) lookup(layout.reports, id, 'report')
  }
}

export function validatePageLayout(project: PageLayoutProject): void {
  const { layout, datasets, legacyInsertion } = project
  if (layout.version !== 2 && layout.version !== 3) throw new Error('Unsupported page layout version')
  if (project.assets.length !== project.audit.length) throw new Error('Incomplete page resources')
  if (!layout.sections.length) throw new Error('Empty page layout')
  if (Object.prototype.hasOwnProperty.call(layout.reports, '') || Object.prototype.hasOwnProperty.call(layout.patterns, '') || Object.prototype.hasOwnProperty.call(datasets, '')) {
    throw new Error('Empty layout key')
  }
  if (layout.snapshot && layout.dataFiles !== undefined) throw new Error('A layout snapshot cannot link to data files')
  const dataFiles = layout.snapshot ? layout.snapshot.dataFiles : layout.dataFiles
  if (dataFiles !== undefined) {
    if (!dataFiles || typeof dataFiles !== 'object' || Array.isArray(dataFiles)) {
      throw new Error('Invalid layout data files')
    }
    for (const [key, file] of Object.entries(dataFiles)) {
      lookup(datasets, key, 'dataset')
      if (typeof file?.path !== 'string' || !file.path.trim() || typeof file.workspace !== 'string' || !file.workspace.trim()) {
        throw new Error('Invalid data file reference: ' + key)
      }
    }
  }
  for (const [id, origin] of Object.entries(layout.reportOrigins ?? {})) {
    if ('path' in lookup(layout.reports, id, 'report') || typeof origin?.path !== 'string' || !origin.path ||
      typeof origin.workspace !== 'string' || !origin.workspace) throw new Error('Invalid embedded report origin: ' + id)
  }
  for (const report of Object.values(layout.reports)) {
    if ('path' in report) {
      if (typeof report.path !== 'string' || !report.path || typeof report.workspace !== 'string' || !report.workspace) throw new Error('Invalid report reference')
    } else {
      checkReportDocument(report)
      if (report.underlay) throw new Error('A nested report cannot own a paper underlay')
    }
  }
  for (const [key, source] of Object.entries(datasets)) {
    if (Array.isArray(source)) {
      for (const row of source) {
        if (typeof row?.design !== 'string' || !row.values || typeof row.values !== 'object' || Array.isArray(row.values)) {
          throw new Error('Invalid layout record: ' + key)
        }
      }
    } else {
      if (!Array.isArray(source?.rows) || source.rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error('Invalid dataset: ' + key)
      }
      const metadata = source.recordMetadata
      if (metadata && (metadata.length !== source.rows.length || metadata.some(entry => typeof entry?.design !== 'string'))) {
        throw new Error('Invalid record metadata: ' + key)
      }
    }
  }
  validateListingIds(datasets)
  for (const [id, pattern] of Object.entries(layout.patterns)) {
    if (pattern.content || pattern.areas?.some(area => area.content)) throw new Error('Compiled content in layout pattern: ' + id)
    const binding = pattern.reports
    if (!binding) continue
    checkBindings(layout, binding)
    if (pattern.areas && (binding.detail || binding.heading || binding.replaced)) throw new Error('Unassigned report: ' + id)
    for (const [area, pair] of Object.entries(binding.areas ?? {})) {
      if (!pattern.areas?.some(a => a.id === area)) throw new Error('Unknown pattern area: ' + area)
      checkBindings(layout, pair)
    }
  }
  const ids = new Set<string>()
  const sections: PageSection[] = []
  const references = layout.sections.some(s => s.kind === 'pattern' && s.rules?.reference)
  const placements: CompositionPage[] = []
  const definitions: PageSection[] = []
  let count = 0
  function flush() {
    const run = paginateComposition({ patterns: layout.patterns, sections })
    if (references) {
      for (const page of run) {
        page.sectionIndex! += definitions.length
        for (const item of page.items) if (item.sectionIndex !== undefined) item.sectionIndex += definitions.length
        placements.push(page)
      }
      definitions.push(...sections)
    }
    count += run.length
    sections.length = 0
  }
  for (const section of layout.sections) {
    if (typeof section.id !== 'string' || !section.id || ids.has(section.id)) throw new Error('Duplicate or empty section ID: ' + section.id)
    ids.add(section.id)
    if (section.kind === 'report') {
      flush()
      const report = lookup(layout.reports, section.reportId, 'report')
      if (section.dataKey !== undefined) lookup(datasets, section.dataKey, 'dataset')
      else if (!('path' in report)) throw new Error('Missing report data: ' + section.id)
    } else if (section.kind === 'pattern') {
      const pattern = lookup(layout.patterns, section.patternId, 'pattern')
      const rules = section.rules
      if (rules?.flow) {
        for (const id of ruleReports(rules.flow)) lookup(layout.reports, id, 'rule report')
        const candidates = [pattern, ...(rules.flow.pages ?? []).map(page => lookup(layout.patterns, page.pattern, 'page pattern'))]
        for (const detail of rules.flow.details ?? []) {
          if (detail.area !== undefined && !candidates.some(p=>p.areas?.some(a=>a.id===detail.area &&
            (a.source.type==='main'||a.source.type==='continue')))) throw new Error('Unknown layout rule area: ' + detail.area)
        }
      }
      if (rules?.group && !pattern.reports?.heading && !pattern.areas?.some(a => a.source.type === 'main' && pattern.reports?.areas?.[a.id]?.heading))
        throw new Error('Group headings require a heading report')
      if (rules?.index && (!pattern.reports?.detail || records(datasets, section.dataKey).length || rules.reference))
        throw new Error('An index requires an empty pattern with a detail report')
      for (const rule of rules?.variants ?? []) {
        if (!lookup(layout.patterns, rule.pattern, 'variant').reports?.detail) throw new Error('Missing variant report: ' + rule.pattern)
      }
      // Structural validation has no fonts. Measured pagination runs on the projection.
      const structural = rules?.height?.text || rules?.flow?.fitText || rules?.flow?.fitReports?.length
        ? { ...section, rules: { ...rules, height: undefined, flow: rules.flow && { ...rules.flow, fitText: undefined, fitReports: undefined } } } : section
      const preview=patternSection(structural, datasets)
      if (!rules?.flow && preview.records.some(r=>r.locks?.some(l=>l.section===section.id)))
        throw new Error('Release fixed placements before removing layout rules')
      if (structural!==section) preview.records=preview.records.map(r=>({...r,locks:undefined}))
      sections.push(preview)
    } else throw new Error('Unknown layout section type')
  }
  flush()
  if (project.underlays) {
    const used = new Set<string>()
    for (const u of project.underlays) {
      if (!ids.has(u.sectionId) || used.has(u.sectionId) || !validUnderlayGeometry(u) ||
          !(u.image instanceof Blob) || u.image.type !== 'image/png' || !u.image.size) {
        throw new Error('Invalid layout underlay')
      }
      used.add(u.sectionId)
    }
  }
  if (references) catalogLocations(placements, definitions)
  if (legacyInsertion && (!Number.isInteger(legacyInsertion.before) || legacyInsertion.before < 1 || legacyInsertion.before > count)) {
    throw new Error('Report insertion outside the layout')
  }
}

/** Drop design attachments only when their owning definition is removed. */
export function layoutUnderlaysForSections(underlays: LayoutUnderlay[], sections: LayoutSection[]): LayoutUnderlay[] {
  const ids = new Set(sections.map(section => section.id))
  return underlays.filter(u => ids.has(u.sectionId))
}

/** Convert a pattern editor snapshot to the ordered parent document.
 * Reusing a bound report updates its definition once, including sibling uses. */
export function pageLayoutFromComposition<Audit>(project: CompositionProject<Audit>, previous?: PageLayoutProject<Audit>,
  resolved: ResolvedLayoutReports = {}): PageLayoutProject<Audit> {
  const old = previous?.layout
  const reports = { ...old?.reports }
  const reportIds = new Set(Object.keys(reports))
  const reportKeys = new Map<ReportDocument, string>()
  for (const [id, doc] of Object.entries(reports)) if (!('path' in doc)) reportKeys.set(doc, id)
  function register(doc: ReportDocument, prior?: string) {
    if (prior && old) {
      const original = lookup(old.reports, prior, 'report')
      if ('path' in original) {
        if (!same(doc, lookup(resolved, prior, 'resolved report').template)) throw new Error('Edit linked report at its source: ' + original.path)
        return prior
      }
      if (!same(doc, original)) {
        if (reports[prior] !== original && !same(reports[prior], doc)) throw new Error('Conflicting shared report edits: ' + prior)
        reports[prior] = withoutReportUnderlay(doc)
      }
      return prior
    }
    const shared = reportKeys.get(doc)
    if (shared) return shared
    const id = nextId('report', reportIds)
    reports[id] = withoutReportUnderlay(doc)
    reportKeys.set(doc, id)
    return id
  }
  function bind(pair: AreaTemplates, prior?: LayoutReportBinding): LayoutReportBinding {
    const result: LayoutReportBinding = {}
    if (pair.detail) result.detail = register(pair.detail, pair.reportIds?.detail ?? prior?.detail)
    if (pair.heading) result.heading = register(pair.heading, pair.reportIds?.heading ?? prior?.heading)
    if (pair.replaced) result.replaced = pair.replaced
    return result
  }
  for (const [id, pair] of Object.entries(project.ruleReports ?? {})) register(pair.detail!, id)
  const patterns: PageLayout['patterns'] = Object.create(null)
  for (const [id, pattern] of Object.entries(project.data.patterns)) {
    const pair = project.templates?.[id]
    const prior = old?.patterns[id]?.reports
    const next: LayoutPattern = { ...pattern }
    if (pair) {
      next.reports = bind(pair, prior)
      if (pair.areas) next.reports.areas = Object.fromEntries(Object.entries(pair.areas).map(([area, sub]) =>
        [area, bind(sub, prior?.areas?.[area])]))
    }
    patterns[id] = next
  }
  const datasets: LayoutDatasets = { ...previous?.datasets }
  const dataIds = new Set(Object.keys(datasets))
  const sectionIds = new Set(old?.sections.map(s => s.id))
  for (const part of project.data.sections) if (part.sectionId) sectionIds.add(part.sectionId)
  const byId = new Map(old?.sections.map(section => [section.id, section]))
  const bound = new Map<string, PageRecord[]>()
  function store(rows: PageRecord[], prior?: string) {
    const key = prior ?? nextId('data', dataIds)
    const original = previous?.datasets[key]
    if (rows === original) return key
    if (original && same(rows, records(previous!.datasets, key))) return key
    if (bound.has(key) && !same(bound.get(key), rows)) throw new Error('Conflicting shared data edits: ' + key)
    bound.set(key, rows)
    if (original && !Array.isArray(original)) {
      const source: LayoutDataSource = { ...original, rows: rows.map(row => row.values) }
      if (original.recordMetadata || rows.some(row => row.design !== 'blank' || Object.keys(row).length > 2)) {
        source.recordMetadata = rows.map(({ values, ...metadata }) => metadata)
      }
      datasets[key] = source
    } else datasets[key] = rows
    return key
  }
  const sections: LayoutSection[] = []
  const preceding = new Map<string, LayoutReportSection[]>()
  let pending: LayoutReportSection[] = []
  for (const section of old?.sections ?? []) {
    if (section.kind === 'report') pending.push(section)
    else if (pending.length) { preceding.set(section.id, pending); pending = [] }
  }
  for (const part of project.data.sections) {
    const prior = part.sectionId && byId.get(part.sectionId)
    if (prior && prior.kind !== 'pattern') throw new Error('Invalid pattern section ID')
    const id = part.sectionId ?? nextId('section', sectionIds)
    const before = preceding.get(id)
    if (before) { sections.push(...before); preceding.delete(id) }
    const section: LayoutPatternSection = {
      id, kind: 'pattern', patternId: part.pattern, dataKey: store(part.records, prior ? prior.dataKey : undefined),
      furniture: part.furniture,
    }
    if (part.offset) section.offset = part.offset
    if (part.rules) section.rules = part.rules
    if (part.areaRecords) section.areaDataKeys = Object.fromEntries(Object.entries(part.areaRecords).map(([area, rows]) =>
      [area, store(rows, prior ? prior.areaDataKeys?.[area] : undefined)]))
    if (part.start !== undefined) section.start = part.start
    if (part.gap !== undefined) section.gap = part.gap
    sections.push(section)
  }
  if (preceding.size) throw new Error('Missing section following a report')
  sections.push(...pending)
  const result: PageLayoutProject<Audit> = {
    layout: { version: layoutVersion(sections, datasets), reports, patterns, sections }, datasets, assets: project.assets, audit: project.audit,
  }
  if (previous?.underlays) result.underlays = layoutUnderlaysForSections(previous.underlays, sections)
  if (old?.dataFiles) result.layout.dataFiles = old.dataFiles
  if (old?.reportOrigins) result.layout.reportOrigins = old.reportOrigins
  if (old?.snapshot) result.layout.snapshot = old.snapshot
  if (project.insertion) result.legacyInsertion = project.insertion
  validatePageLayout(result)
  return result
}

export type LayoutFitImages = Record<string, Record<string,string | Uint8Array>>

function measurementBindings(layout:PageLayoutProject['layout'],section:LayoutPatternSection) {
  const bindings:Record<string,string>=Object.create(null)
  const choices=section.rules!.flow!.pages??[]
  for (const id of new Set([section.patternId,...choices.filter(r=>!r.disabled).map(r=>r.pattern)])) {
    const p=layout.patterns[id]!
    if (!p.areas) bindings[JSON.stringify([id,null])]=p.reports?.detail??''
    else for (const area of p.areas) if (area.source.type==='main'||area.source.type==='continue')
      bindings[JSON.stringify([id,area.id])]=p.reports?.areas?.[area.id]?.detail??''
  }
  return bindings
}

/** Load the image resources once per report before synchronous grid measurement. */
export async function resolveLayoutFitImages(project:PageLayoutProject,resolved:ResolvedLayoutReports,
  load:(report:string,ref:string)=>Promise<string|Uint8Array|null>):Promise<LayoutFitImages> {
  const images:LayoutFitImages=Object.create(null)
  for (const section of project.layout.sections) {
    if (section.kind!=='pattern'||!section.rules?.flow?.fitReports?.length) continue
    const flow=section.rules.flow
    const prepare=layoutInput(flow)
    const possible=measurementReports(flow,measurementBindings(project.layout,section))
    const targets=new Map(flow.fitReports!.map(f=>[f.report,[] as {input:PageRecord,definite:boolean}[]]))
    const filter=section.rules.filter
    for (const row of records(project.datasets,section.dataKey)) {
      if (row.heading || row.vacant || filter && row.values[filter.field]!==filter.equals) continue
      const input=prepare(row)
      if (!input) continue
      const choices=possible(input.values)
      for (const id of choices.keys()) targets.get(id)?.push({input,definite:choices.size===1})
    }
    for (const rule of flow.fitReports!) {
      const id=rule.report
      const rows=targets.get(id)!
      if (!rows.length) continue
      const source=lookup(project.layout.reports,id,'report')
      const report='path' in source?lookup(resolved,id,'resolved report').template:source
      const refs=new Map<string,boolean>()
      function visit(elements:import('../types/template.js').ElementDef[]) {
        for (const element of elements) {
          if (element.type==='frame') visit(element.elements??[])
          if (element.type!=='image') continue
          if (typeof element.sourceExpression==='function' || typeof element.printWhenExpression==='function') throw new Error('Expected a document image expression')
          for (const {input:item,definite} of rows) {
            const context={field:item.values,param:flow.parameters}
            if (element.printWhenExpression && !evaluateScopedExpression(element.printWhenExpression,context)) continue
            const ref=element.sourceExpression ? evaluateScopedExpression(element.sourceExpression,context)??element.source : element.source
            if (typeof ref==='string'&&ref) refs.set(ref,(definite && element.onError==='error')||refs.get(ref)===true)
            if (!element.sourceExpression && !element.printWhenExpression && definite) break
          }
        }
      }
      const compiled=compileReportDocument(normalizeTemplate(report))
      for (const band of compiled.bands.details??[]) visit(band.elements??[])
      const map=images[id]??=Object.create(null)
      for (const [ref,required] of refs) {
        if (Object.prototype.hasOwnProperty.call(map,ref)||ref.startsWith('data:')) continue
        const key=project.layout.reportOrigins?.[id] || 'path' in source?id:undefined
        const snapshot=project.layout.snapshot
        const captureKey=JSON.stringify([key,ref])
        // Frozen editions only capture resources used by the printed reports.
        if (snapshot && !required && !Object.prototype.hasOwnProperty.call(snapshot.images,captureKey)) continue
        const data=snapshot?lookup(snapshot.images,captureKey,'captured image'):await load(id,ref)
        if (data===null) {
          if (required) throw new Error('Missing measurement image in '+id+': '+ref)
          continue
        }
        map[ref]=data
      }
    }
  }
  return images
}

/** Editable projection for the existing grid, including imported artwork. */
export function layoutComposition<Audit>(project: PageLayoutProject<Audit>, resolved: ResolvedLayoutReports = {}, fonts?: FontMap, images?:LayoutFitImages): CompositionProject<Audit> {
  const { layout, datasets } = project
  const patterns: Record<string, PagePattern> = Object.create(null)
  const templates: Record<string, PatternTemplates> = Object.create(null)
  function report(id: string) {
    const doc = lookup(layout.reports, id, 'report')
    return withoutReportUnderlay('path' in doc ? lookup(resolved, id, 'resolved report').template : doc)
  }
  function pair(binding: LayoutReportBinding): AreaTemplates {
    const entry: AreaTemplates = { reportIds: { detail: binding.detail, heading: binding.heading } }
    for (const kind of ['detail', 'heading'] as const) {
      const id = binding[kind]
      if (!id) continue
      entry[kind] = report(id)
      const external = 'path' in layout.reports[id]!
      if (external || layout.reportOrigins?.[id]) {
        entry.linked ??= {}
        entry.linked[kind] = { id, options: external ? resolved[id]!.options : originOptions(layout, id) }
      }
    }
    if (binding.replaced) entry.replaced = binding.replaced
    return entry
  }
  for (const [id, pattern] of Object.entries(layout.patterns)) {
    const { reports, ...definition } = pattern
    patterns[id] = definition
    if (!reports) continue
    const target = pair(reports) as PatternTemplates
    if (reports.areas) target.areas = Object.fromEntries(Object.entries(reports.areas).map(([area, sub]) => [area, pair(sub)]))
    templates[id] = target
  }
  const sections: PageSection[] = []
  for (const section of layout.sections) if (section.kind === 'pattern') {
    const projected=patternSection(section,datasets)
    if (section.rules?.flow?.fitReports?.length) projected.fitBindings=measurementBindings(layout,section)
    sections.push(projected)
  }
  for (const section of sections) {
    const flow=section.rules?.flow
    if (flow?.fitReports?.length) {
      section.fitSources=Object.fromEntries(flow.fitReports.map(({report:id})=>[id,{
        template:compileReportDocument(normalizeTemplate(report(id))),
        options:{...(resolved[id]?.options ?? originOptions(layout,id)),
          resources:images?.[id]?{...resolved[id]?.options?.resources,images:images[id]}:resolved[id]?.options?.resources},
      }]))
    }
    measureCatalog(section, fonts, patterns, positionPattern)
  }
  const result: CompositionProject<Audit> = { data: { patterns, sections }, assets: project.assets, audit: project.audit }
  for (const section of sections) if (section.rules?.flow) {
    result.ruleReports ??= Object.create(null)
    for (const id of ruleReports(section.rules.flow)) result.ruleReports![id] = pair({ detail: id })
  }
  if (Object.keys(templates).length) result.templates = templates
  if (project.legacyInsertion) result.insertion = project.legacyInsertion
  return result
}

function layoutVersion(sections: LayoutSection[], datasets: LayoutDatasets): 2 | 3 {
  for (const section of sections) {
    if (section.kind !== 'pattern') continue
    if (section.rules?.flow || section.furniture.some(row => row.groupedText)) return 3
  }
  for (const source of Object.values(datasets)) {
    const rows = Array.isArray(source) ? source : source.recordMetadata
    if (rows?.some(row => row.groupedText)) return 3
  }
  return 2
}

export function pageLayoutParts(project: PageLayoutProject): Blob[] {
  validatePageLayout(project)
  const { assets, underlays, ...raw } = project
  const metadata = { ...raw, layout: { ...raw.layout, version: layoutVersion(project.layout.sections, project.datasets) } }
  const signature = project.layout.sections.some(s => s.kind === 'pattern' && hasIndependentEdges(s.offset)) ? 0x54535034 : 0x54535032
  if (!underlays?.length) return layoutArchiveParts(signature, metadata, assets)
  const entries = underlays.map(({ image, ...entry }) => entry)
  return layoutArchiveParts(signature, { ...metadata, underlays: entries }, assets, underlays.map(u => u.image))
}

export function savePageLayout(project: PageLayoutProject): Blob {
  return packLayoutParts(pageLayoutParts(project))
}

export async function openPageLayout<Audit = unknown>(file: Blob): Promise<PageLayoutProject<Audit>> {
  const archive = await readLayoutArchive<Audit>(file)
  if (archive.version === 0x54535031) return pageLayoutFromComposition(readComposition(archive))
  const { layout, datasets, legacyInsertion, underlays } = archive.header as PageLayoutProject<Audit>
  const project: PageLayoutProject<Audit> = { layout, datasets, legacyInsertion, assets: archive.assets, audit: archive.audit }
  if ((underlays?.length ?? 0) !== archive.attachments.length) throw new Error('Incomplete layout underlays')
  if (underlays) project.underlays = underlays.map((entry, i) => ({
    ...entry, image: archive.attachments[i]!.slice(0, undefined, 'image/png'),
  }))
  validatePageLayout(project)
  for (const [id, doc] of Object.entries(layout.reports)) {
    if (!('path' in doc)) layout.reports[id] = normalizeTemplate(doc)
  }
  return project
}

/** A lock follows the original listing, even when the same data is used in other sections. */
export function setLayoutPositionLock<A>(project:PageLayoutProject<A>, sheets:CompositionPage[], sheet:CompositionPage, index:number, locked:boolean):PageLayoutProject<A> {
  const item=sheet.items[index]!
  const owner=item.sectionIndex??sheet.sectionIndex!
  const section=project.layout.sections.filter(s=>s.kind==='pattern')[owner]!
  const key=section.dataKey
  const rows=records(project.datasets,key).slice()
  const target=item.record.sourceValues??item.record.values
  const n=rows.findIndex(r=>r.values===target)
  if (n<0 || item.repeated || item.record.generated || item.record.heading || item.record.vacant)
    throw new Error('Select an original listing to fix its position')
  const first=sheets.find(s=>s.sectionIndex===owner||s.items.some(i=>i.sectionIndex===owner))!
  const locks=(rows[n]!.locks??[]).filter(l=>l.section!==section.id)
  if (locked) locks.push({section:section.id,page:sheet.number-first.number,pattern:item.pattern??sheet.pattern!,
    area:item.area,row:item.row,column:item.column})
  rows[n]={...rows[n]!,locks:locks.length?locks:undefined}
  const remain=rows.some(r=>r.locks?.some(l=>l.section===section.id))
  const flow={...section.rules?.flow}
  if (remain) flow.lockPositions=true
  else delete flow.lockPositions
  const rules={...section.rules,flow:Object.keys(flow).length?flow:undefined}
  const sections=project.layout.sections.map(s=>s===section?{...section,rules}:s)
  return {...project,layout:{...project.layout,version:layoutVersion(sections,project.datasets),sections},
    datasets:{...project.datasets,[key]:storeRevisionRows(project.datasets[key]!,rows)}}
}

/** Each binding may occur in multiple areas or in both heading and detail. */
export function layoutPatternReportIds(pattern: LayoutPattern): string[] {
  const binding = pattern.reports
  if (!binding) return []
  const ids = new Set<string>()
  for (const pair of [binding, ...Object.values(binding.areas ?? {})]) {
    if (pair.detail) ids.add(pair.detail)
    if (pair.heading) ids.add(pair.heading)
  }
  return [...ids]
}

export interface LayoutFrame {
  x: number
  y: number
  width: number
  height: number
}

function patternFrame(pattern: Pick<PagePattern, 'master' | 'areas'>, area?: string): LayoutFrame {
  if (pattern.areas) {
    const target = pattern.areas.find(a => a.id === area)
    if (!target) throw new Error('Unknown pattern area: ' + area)
    const { x, y, width, height } = target
    return { x, y, width, height }
  }
  if (area !== undefined) throw new Error('Expected a single grid')
  const { margins, width, height } = pattern.master
  const x = margins?.left ?? 0, y = margins?.top ?? 0
  return { x, y, width: width - x - (margins?.right ?? 0), height: height - y - (margins?.bottom ?? 0) }
}

function frameTarget(layout: PageLayout, index: number) {
  const section = layout.sections[index]
  if (section?.kind !== 'pattern') throw new Error('Expected a pattern section')
  const pattern = layout.patterns[section.patternId]!
  return { section, pattern, placed: positionPattern(pattern, section.offset) }
}

/** Bounds in design sheet coordinates, before pagination. */
export function layoutPatternFrame(layout: PageLayout, index: number, area?: string): LayoutFrame {
  return patternFrame(frameTarget(layout, index).placed, area)
}

/** Shared edge travel and minimum track extents, in the active design sheet's coordinates. */
export function layoutPatternLimits(layout: PageLayout, index: number, area?: string) {
  const { section, pattern, placed } = frameTarget(layout, index)
  const current = patternFrame(placed, area)
  let x = 0, y = 0, right = placed.master.width, bottom = placed.master.height
  let minWidth = 0, minHeight = 0
  function include(p: PagePattern) {
    for (const master of [p.master, p.left, p.right]) {
      if (!master) continue
      const tracks = p.areas ? p.areas.find(a => a.id === area)! : master
      const box = patternFrame({ master, areas: p.areas }, area)
      const sx = p.areas ? current.width / box.width : 1
      const sy = p.areas ? current.height / box.height : 1
      x = Math.max(x, current.x - box.x * sx)
      y = Math.max(y, current.y - box.y * sy)
      right = Math.min(right, current.x + current.width + (master.width - box.x - box.width) * sx)
      bottom = Math.min(bottom, current.y + current.height + (master.height - box.y - box.height) * sy)
      const margin = p.areas ? tracks.margins : undefined
      const w = (tracks.columns - 1) * (tracks.columnGap ?? 0) + (margin?.left ?? 0) + (margin?.right ?? 0)
      const h = (tracks.rows - 1) * (tracks.rowGap ?? 0) + (margin?.top ?? 0) + (margin?.bottom ?? 0)
      minWidth = Math.max(minWidth, current.width - (box.width - w - tracks.columns) * sx)
      minHeight = Math.max(minHeight, current.height - (box.height - h - tracks.rows) * sy)
    }
  }
  include(pattern)
  for (const item of layout.sections) {
    if (item.kind === 'pattern' && item.patternId === section.patternId && item.offset)
      include(positionPattern(pattern, item.offset))
  }
  return { x, y, right, bottom, minWidth: Math.min(current.width, minWidth), minHeight: Math.min(current.height, minHeight) }
}

/** Move the shared grid edges in design coordinates, retaining each placement's own offsets. */
export function setLayoutPatternFrame<A>(project: PageLayoutProject<A>, index: number, frame: LayoutFrame, area?: string): PageLayoutProject<A> {
  const { layout } = project
  if (layout.snapshot) throw new Error('Cannot edit a layout snapshot')
  const { section, pattern, placed } = frameTarget(layout, index)
  const before = patternFrame(placed, area)
  const dx = frame.x - before.x, dy = frame.y - before.y
  const dw = frame.width - before.width, dh = frame.height - before.height
  if (!dx && !dy && !dw && !dh) return project
  let next: LayoutPattern
  if (pattern.areas) {
    const areas = pattern.areas.map(a => {
      if (a.id !== area) return a
      const sx = a.width / before.width, sy = a.height / before.height
      return { ...a, x: a.x + dx * sx, y: a.y + dy * sy, width: a.width + dw * sx, height: a.height + dh * sy }
    })
    next = { ...pattern, areas }
  } else {
    next = positionPattern(pattern, { x: dx, y: dy, endX: dx + dw, endY: dy + dh })
    for (const item of layout.sections) {
      if (item.kind !== 'pattern' || item.patternId !== section.patternId) continue
      const p = positionPattern(next, item.offset)
      for (const master of [p.master, p.left, p.right]) if (master) layoutGrid([0], { master })
    }
  }
  const result = { ...project, layout: { ...layout, patterns: { ...layout.patterns, [section.patternId]: next } } }
  validatePageLayout(result)
  return result
}

export type LayoutPatternPlacement = {
  patternId: string
  start: 'page' | 'after'
  gap: number
  areaData?: Record<string, unknown>
} & ({ mode: 'reuse' } | { mode: 'duplicate'; copyReports: readonly string[] })

/** A copied file keeps its resource directory, without requiring the original report to load. */
function originOptions(layout: PageLayout, id: string) {
  const origin = layout.reportOrigins?.[id]
  if (!origin) return
  const path = origin.path.replace(/\\/g, '/')
  return { workingDirectory: path.substring(0, path.lastIndexOf('/')) }
}

function duplicatePattern(layout: PageLayout, source: LayoutPattern, selected: readonly string[], resolved: ResolvedLayoutReports) {
  const pattern = structuredClone(source)
  const patternId = nextId('pattern', new Set(Object.keys(layout.patterns)))
  const next = { ...layout, patterns: { ...layout.patterns, [patternId]: pattern }, reports: { ...layout.reports } }
  const used = new Set(layoutPatternReportIds(source))
  const ids = new Set(Object.keys(layout.reports))
  const copies = new Map<string, string>()
  for (const id of selected) {
    if (!used.delete(id)) throw new Error('Unknown or repeated pattern report: ' + id)
    const report = lookup(layout.reports, id, 'report')
    const document = 'path' in report ? lookup(resolved, id, 'resolved report').template : report
    const copy = nextId('report', ids)
    copies.set(id, copy)
    next.reports[copy] = structuredClone(withoutReportUnderlay(document))
    const origin = 'path' in report ? report : layout.reportOrigins?.[id]
    if (origin) next.reportOrigins = { ...next.reportOrigins, [copy]: { ...origin } }
  }
  const binding = pattern.reports
  if (binding) {
    for (const pair of [binding, ...Object.values(binding.areas ?? {})]) {
      // Native PDF paths belong to the source records only.
      delete pair.replaced
      for (const kind of ['detail', 'heading'] as const) {
        const id = pair[kind]
        if (id && copies.has(id)) pair[kind] = copies.get(id)!
      }
    }
  }
  return { patternId, next }
}

/** Insert a definition at a logical position with independent data for this placement. */
export function insertLayoutPattern<A>(project: PageLayoutProject<A>, index: number,
  settings: LayoutPatternPlacement | { mode: 'new'; master: PagePattern['master']; start: 'page' | 'after'; gap: number },
  input?: unknown, resolved: ResolvedLayoutReports = {}): PageLayoutProject<A> {
  const { layout } = project
  if (layout.snapshot) throw new Error('Cannot edit a layout snapshot')
  if (!Number.isInteger(index) || index < 0 || index > layout.sections.length) throw new RangeError('Invalid pattern position')
  if (settings.start === 'after' && layout.sections[index - 1]?.kind !== 'pattern') throw new Error('Expected a preceding pattern')
  let patternId: string, next: PageLayout
  if (settings.mode === 'new') {
    layoutGrid([0], { master: settings.master })
    patternId = nextId('pattern', new Set(Object.keys(layout.patterns)))
    const definition: LayoutPattern = { master: structuredClone(settings.master), repeat: false, keep: 0, spacing: 'compact' }
    next = { ...layout, patterns: { ...layout.patterns, [patternId]: definition } }
  } else {
    const source = lookup(layout.patterns, settings.patternId, 'pattern')
    if (settings.mode === 'duplicate') {
      const copy = duplicatePattern(layout, source, settings.copyReports, resolved)
      patternId = copy.patternId
      next = copy.next
    } else {
      patternId = settings.patternId
      next = layout
    }
  }
  const datasets = { ...project.datasets }
  const dataIds = new Set(Object.keys(datasets))
  function addData(value: unknown) {
    const key = nextId('data', dataIds)
    datasets[key] = { rows: value === undefined ? [] : structuredClone(layoutRows(value)) }
    return key
  }
  const section: LayoutPatternSection = {
    id: nextId('section', new Set(layout.sections.map(s => s.id))),
    kind: 'pattern', patternId, dataKey: addData(input),
    start: settings.start, gap: settings.gap, furniture: [],
  }
  if (settings.mode !== 'new' && settings.areaData) {
    const pattern = next.patterns[patternId]!
    const keys: [string, string][] = []
    for (const [id, value] of Object.entries(settings.areaData)) {
      if (!pattern.areas?.some(a => a.id === id && a.source.type === 'independent')) throw new Error('Expected an independent area: ' + id)
      keys.push([id, addData(value)])
    }
    section.areaDataKeys = Object.fromEntries(keys)
  }
  const sections = layout.sections.slice()
  sections.splice(index, 0, section)
  const result = { ...project, datasets, layout: { ...next, sections } }
  validatePageLayout(result)
  return result
}

export function pageLayoutFromReports<A = unknown>(files: readonly ReportReference[]): PageLayoutProject<A> {
  const layout: PageLayout = { version: 2, patterns: {}, reports: {}, sections: [] }
  const ids = new Map<string, string>()
  for (const { workspace, path } of files) {
    const key = JSON.stringify([workspace, path])
    let reportId = ids.get(key)
    if (!reportId) {
      reportId = 'report' + (ids.size + 1)
      ids.set(key, reportId)
      layout.reports[reportId] = { workspace, path }
    }
    layout.sections.push({ kind: 'report', id: 'section' + (layout.sections.length + 1), reportId })
  }
  const project = { layout, datasets: {}, audit: [], assets: [] }
  validatePageLayout(project)
  return project
}

export function insertLayoutReport<A>(project: PageLayoutProject<A>, index: number, report: ReportReference | ReportDocument | string,
  data?: DataSource | string): PageLayoutProject<A> {
  const { layout } = project
  if (!Number.isInteger(index) || index < 0 || index > layout.sections.length) throw new RangeError('Invalid report position')
  const sections = layout.sections.slice()
  const reports = { ...layout.reports }
  let reportId: string
  if (typeof report === 'string') reportId = report
  else {
    const shared = Object.keys(reports).find(id => {
      const entry = reports[id]!
      return entry === report || ('path' in entry && 'path' in report && entry.workspace === report.workspace && entry.path === report.path)
    })
    reportId = shared ?? nextId('report', new Set(Object.keys(reports)))
    reports[reportId] = 'path' in report ? report : withoutReportUnderlay(report)
  }
  const id = nextId('section', new Set(sections.map(s => s.id)))
  const section: LayoutReportSection = { id, kind: 'report', reportId }
  const datasets = { ...project.datasets }
  if (typeof data === 'string') section.dataKey = data
  else if (data) {
    section.dataKey = nextId('data', new Set(Object.keys(datasets)))
    datasets[section.dataKey] = data
  }
  sections.splice(index, 0, section)
  const next = { ...project, datasets, layout: { ...layout, reports, sections } }
  validatePageLayout(next)
  return next
}

export function removeLayoutReport<A>(project: PageLayoutProject<A>, index: number): PageLayoutProject<A> {
  const sections = project.layout.sections.slice()
  if (sections[index]?.kind !== 'report') throw new RangeError('Expected a report section')
  sections.splice(index, 1)
  const next = { ...project, layout: { ...project.layout, sections } }
  if (project.underlays) next.underlays = layoutUnderlaysForSections(project.underlays, sections)
  validatePageLayout(next)
  return next
}

export function moveLayoutSection<A>(project: PageLayoutProject<A>, from: number, to: number): PageLayoutProject<A> {
  const sections = project.layout.sections.slice()
  if (!sections[from] || !sections[to]) throw new RangeError('Invalid section position')
  const section = sections.splice(from, 1)[0]!
  sections.splice(to, 0, section)
  const next = { ...project, layout: { ...project.layout, sections } }
  validatePageLayout(next)
  return next
}

export function bindLayoutReport<A>(project: PageLayoutProject<A>, patternId: string, area: string | undefined,
  kind: 'detail' | 'heading', reportId: string): PageLayoutProject<A> {
  const { layout } = project
  const pattern = lookup(layout.patterns, patternId, 'pattern')
  const binding = pattern.reports
  const reports = area === undefined ? { ...binding, [kind]: reportId } :
    { ...binding, areas: { ...binding?.areas, [area]: { ...binding?.areas?.[area], [kind]: reportId } } }
  const next = { ...project, layout: { ...layout, patterns: { ...layout.patterns, [patternId]: { ...pattern, reports } } } }
  validatePageLayout(next)
  return next
}

type ReportEntry = { kind: 'report'; sectionId: string; reportId: string; input: ReportBookInput }
type PatternEntry = { kind: 'pattern'; sectionId: string; index: number }
export interface PageLayoutBook {
  book: PageComposition
  sequence: (ReportEntry | PatternEntry)[]
  legacy?: { before: number; input: ReportBookInput }
}

export type LayoutPage =
  | { kind: 'pattern'; definition: number; sheet: CompositionPage }
  | { kind: 'report'; definition: number; reportId: string; page: number }
  | { kind: 'legacy'; page: number }

export function freezeLayout<A>(project: PageLayoutProject<A>, resolved: ResolvedLayoutReports, resources: LayoutResources): PageLayoutProject<A> {
  const reports: LayoutSnapshot['reports'] = Object.create(null)
  for (const [id, value] of Object.entries(resolved)) {
    const file = id ? project.layout.reports[id]! : project.legacyInsertion!.file
    if (!('path' in file)) throw new Error('Expected linked report: ' + id)
    reports[id] = { file, template: withoutReportUnderlay(value.template), data: value.data, workingDirectory: value.options?.workingDirectory }
  }
  const { dataFiles, ...layout } = project.layout
  const snapshot: LayoutSnapshot = { ...resources, reports }
  const links = layout.snapshot ? layout.snapshot.dataFiles : dataFiles
  if (links) snapshot.dataFiles = links
  return { ...project, layout: { ...layout, snapshot } }
}

export async function resolveLayoutReports(project: PageLayoutProject, resolve?: LayoutReportResolver): Promise<ResolvedLayoutReports> {
  const result: ResolvedLayoutReports = Object.create(null)
  const files = new Map<string, ResolvedLayoutReport>()
  async function load(id: string, file: ReportReference) {
    if (project.layout.snapshot) {
      const entry = lookup(project.layout.snapshot.reports, id, 'captured report')
      if (entry.file.workspace !== file.workspace || entry.file.path !== file.path) throw new Error('Captured source changed: ' + id)
      checkReportDocument(entry.template)
      result[id] = { template: withoutReportUnderlay(entry.template), data: entry.data, options: { workingDirectory: entry.workingDirectory } }
      return
    }
    if (!resolve) throw new Error('A report resolver is required for ' + file.path)
    const key = JSON.stringify([file.workspace, file.path])
    let input = files.get(key)
    if (!input) {
      input = await resolve(file)
      checkReportDocument(input.template)
      if (input.template.underlay) input = { ...input, template: withoutReportUnderlay(input.template) }
      files.set(key, input)
    }
    result[id] = input
  }
  const used = new Set<string>()
  for (const section of project.layout.sections) if (section.kind === 'report') used.add(section.reportId)
  for (const section of project.layout.sections) if (section.kind === 'pattern' && section.rules?.flow) {
    for (const id of ruleReports(section.rules.flow)) used.add(id)
  }
  for (const pattern of Object.values(project.layout.patterns)) {
    for (const id of layoutPatternReportIds(pattern)) used.add(id)
  }
  for (const id of used) {
    const report = lookup(project.layout.reports, id, 'report')
    if ('path' in report) await load(id, report)
  }
  if (project.legacyInsertion) await load('', project.legacyInsertion.file)
  return result
}

export function layoutReportInput(project: PageLayoutProject, section: LayoutReportSection, resolved: ResolvedLayoutReports): ReportBookInput {
  const report = lookup(project.layout.reports, section.reportId, 'report')
  const external = 'path' in report ? lookup(resolved, section.reportId, 'resolved report') : undefined
  const data = section.dataKey === undefined ? external!.data : dataSource(project.datasets, section.dataKey)
  return { template: withoutReportUnderlay('path' in report ? external!.template : report), data,
    options: external ? external.options : originOptions(project.layout, section.reportId) }
}

export function layoutSequence(project: PageLayoutProject, resolved: ResolvedLayoutReports): Pick<PageLayoutBook, 'sequence' | 'legacy'> {
  validatePageLayout(project)
  const sequence: PageLayoutBook['sequence'] = []
  let pattern = 0
  for (const section of project.layout.sections) {
    sequence.push(section.kind === 'pattern' ? { kind: 'pattern', sectionId: section.id, index: pattern++ } : {
      kind: 'report', sectionId: section.id, reportId: section.reportId, input: layoutReportInput(project, section, resolved),
    })
  }
  const result: Pick<PageLayoutBook, 'sequence' | 'legacy'> = { sequence }
  if (project.legacyInsertion) {
    const { template, data, options } = lookup(resolved, '', 'legacy report')
    result.legacy = { before: project.legacyInsertion.before, input: { template, data, options } }
  }
  return result
}

export async function preparePageLayout(project: PageLayoutProject, resolved: ResolvedLayoutReports, fonts?: FontMap, images?:LayoutFitImages): Promise<PageLayoutBook> {
  const order = layoutSequence(project, resolved)
  const book = await materializeComposition(layoutComposition(project, resolved, fonts, images))
  return { book, ...order }
}

export type LayoutPlanInput = Pick<PageLayoutBook, 'sequence' | 'legacy'> & { book: Pick<PageComposition, 'patterns' | 'sections'> }

// Keep consecutive patterns together for shared sheets. Start each run on
// the actual next folio, including every page emitted by a band report.
type ReportMeasure = (part: ReportBookInput, reportId: string, definition: number, offset: number) => number

function resolveFolios(input: LayoutPlanInput, measure: ReportMeasure, fonts?: FontMap) {
  const source = input.book.sections
  if (!source.some(section => section.rules?.index || section.rules?.reference)) return input
  let previous: string | undefined
  const seen = new Set<string>()
  for (let pass = 0; pass < 32; pass++) {
    const pages = paginateResolved(input, measure, undefined, fonts).flatMap(page => page.kind === 'pattern' ? [page.sheet] : [])
    const sections = catalogLocations(pages, source)
    for (const [i, section] of sections.entries()) {
      if (source[i] !== section && (section.rules?.index || section.rules?.flow?.fitReports?.length || section.rules?.height?.field === section.rules?.reference?.output))
        measureCatalog(section, fonts, input.book.patterns, positionPattern)
    }
    const key = JSON.stringify(sections.map((s, i) => s === source[i] ? null : s.records.map(r => r.values)))
    if (key === previous) return input
    if (seen.has(key)) break
    previous = key
    seen.add(key)
    input = { ...input, book: { ...input.book, sections } }
  }
  throw new Error('Page references did not converge')
}

export function paginateLayout(input: LayoutPlanInput, reportPages: ReportMeasure, output?: (sheet: CompositionPage) => void, fonts?: FontMap): LayoutPage[] {
  return paginateResolved(resolveFolios(input, reportPages, fonts), reportPages, output, fonts)
}

function paginateResolved(input: LayoutPlanInput,
  reportPages: (part: ReportBookInput, reportId: string, definition: number, offset: number) => number,
  output?: (sheet: CompositionPage) => void, fonts?:FontMap): LayoutPage[] {
  const { book, sequence, legacy } = input
  const pages: LayoutPage[] = []
  let gridPage = 0
  function addReport(part: ReportBookInput, reportId: string, definition: number) {
    const count = reportPages(part, reportId, definition, pages.length)
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Invalid report page count')
    for (let i = 0; i < count; i++) pages.push(definition < 0
      ? { kind: 'legacy', page: i }
      : { kind: 'report', definition, reportId, page: i })
  }
  for (let i = 0; i < sequence.length;) {
    const entry = sequence[i]!
    if (entry.kind === 'report') {
      addReport(entry.input, entry.reportId, i++)
      continue
    }
    const start = i
    while (i < sequence.length && sequence[i]!.kind === 'pattern') i++
    const sections = book.sections.slice(entry.index, entry.index + i - start)
    const run = paginateComposition({ patterns: book.patterns, sections }, pages.length + 1, fonts)
    for (const sheet of run) {
      if (++gridPage === legacy?.before) addReport(legacy.input, '', -1)
      const definition = start + sheet.sectionIndex!
      sheet.sectionIndex! += entry.index
      for (const item of sheet.items) if (item.sectionIndex !== undefined) item.sectionIndex += entry.index
      sheet.number = pages.length + 1
      output?.(sheet)
      pages.push({ kind: 'pattern', definition, sheet })
    }
  }
  if (legacy && gridPage < legacy.before) throw new Error('Report insertion outside the layout')
  return pages
}

// Measure only standalone reports. Imported artwork remains compressed until
// the selected pattern page is requested.
export function measureLayoutReports(input: LayoutPlanInput, options: (reportId: string) => CreateReportOptions) {
  const counts: Record<number, number> = {}
  paginateLayout(input, (part, id, definition, offset) => {
    const count = measurePart({ ...part, options: { ...options(id), ...part.options } }, offset)
    counts[definition] = count
    return count
  }, undefined, input.book.sections.some(s => s.rules?.height?.text || s.rules?.flow?.fitText || s.rules?.flow?.fitReports?.length) ? options('').fontMap : undefined)
  return counts
}

export function renderLayoutPart(part: ReportBookInput, offset: number, total: number) {
  return renderPart(part, offset, total)
}

export function composeLayoutBook(input: PageLayoutBook, font: string, options?: CreateReportOptions,
  reportOptions?: (reportId: string) => CreateReportOptions) {
  let pages: LayoutPage[] = []
  const document = assembleReportBook(append => {
    const resolved = resolveFolios(input, (part, id, _definition, offset) =>
      measurePart({ ...part, options: { ...(reportOptions ? reportOptions(id) : options), ...part.options } }, offset), options?.fontMap)
    pages = paginateResolved(resolved, (part, reportId) => {
      const local = reportOptions ? reportOptions(reportId) : options
      return append({ ...part, options: { ...local, ...part.options } })
    }, sheet => {
      const count = append(compositionPart(sheet, input.book, font, options, reportOptions))
      if (count !== 1) throw new Error('A fixed composition sheet must occupy one page')
    },options?.fontMap)
  }, true)
  return { document, pages }
}

export async function composePageLayout(project: PageLayoutProject, font: string, options?: CreateReportOptions, resolve?: LayoutReportResolver) {
  const resolved = await resolveLayoutReports(project, resolve)
  const images=await resolveLayoutFitImages(project,resolved,async (id,ref)=>{
    const resources=resolved[id]?.options?.resources??options?.resources
    return resources?.images?.[ref]??resources?.resolveImage?.(ref)??null
  })
  const prepared = await preparePageLayout(project, resolved, options?.fontMap, images)
  const snapshot = project.layout.snapshot
  if (!snapshot) return composeLayoutBook(prepared, font, options)
  function captured(scope?: string): CreateReportOptions {
    return { ...options, resources: { ...options?.resources,
      resolveImage: ref => lookup(snapshot!.images, JSON.stringify([scope, ref]), 'captured image') },
      resolveSubreportTemplate(ref, context) {
        const payload = lookup(snapshot!.subreports, JSON.stringify([scope, context.workingDirectory, ref]), 'captured subreport')
        return payload && { template: payload.template }
      },
    }
  }
  return composeLayoutBook(prepared, font, captured(), captured)
}

export function layoutInspection(pages: LayoutPage[], sections: PageSection[]) {
  const issues: import('../layout/preflight.js').LayoutIssue[] = []
  const placements = pages.map((page, index) => {
    if (page.kind !== 'pattern') return []
    const sheet = page.sheet
    return sheet.items.flatMap(({ record, area, x, y, width, height, sectionIndex }, item) => {
      if (record.vacant) return []
      const section = sections[sectionIndex ?? sheet.sectionIndex!]!
      const listing = record.revision?.id
      const id = listing ? JSON.stringify([section.sectionId, listing, area]) : undefined
      if (!record.heading && !record.generated) for (const kind of ['required', 'images'] as const) {
        for (const field of section.rules?.[kind] ?? []) {
          const value = record.values[field]
          if (value == null || typeof value === 'string' && !value.trim()) issues.push({
            code: kind === 'images' ? 'missing-image' : 'missing-value', page: index + 1, path: field, ...(listing === undefined ? {} : { listing }), item,
          })
        }
      }
      const placement: import('../layout/preflight.js').PreflightPlacement & { id: string | undefined } =
        { id, item, x, y, width, height }
      if (listing !== undefined) placement.listing = listing
      return [placement]
    })
  })
  return { placements, issues }
}
