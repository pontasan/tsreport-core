import { catalogSection } from '../layout/catalog.js'
import { layoutRows } from './layout-data.js'
import { areaPlan, areaSlots, type CompositionArea } from '../layout/composition-areas.js'
import { sourceArtwork, composePages, paginateComposition, type CompositionPage, type PageRecord, type PageSection, type PageComposition } from '../layout/composition.js'
import { sourceFields, extractCells, type PageAnalysis, inferPageSection, type PageExtraction } from '../layout/composition-source.js'
import type { CreateReportOptions, ReportBookInput } from '../layout/engine.js'
import type { PdfSourceTextRunDef } from '../types/template.js'
import { createDefaultElement, normalizeTemplate, type ReportDocument } from './model.js'
import { compileReportDocument } from './compile.js'
import { decodeTemplateValue, encodeTemplateValue } from './json.js'
import { hasIndependentEdges, packLayoutArchive, readLayoutArchive, type LayoutArchive } from './layout-archive.js'

export type CompositionData = Pick<PageComposition, 'sections' | 'patterns'>
export type SheetAssets = Pick<PageComposition, 'designs' | 'images'>
export type SheetObservation = Omit<PageExtraction, 'designs' | 'images'>
export type ReportReference = { workspace: string; path: string }
export type AreaTemplates = {
  /** Identity of the parent definitions for an editable projection. */
  reportIds?: Partial<Record<'detail' | 'heading', string>>
  linked?: Partial<Record<'detail' | 'heading', { id: string; options?: CreateReportOptions }>>
  detail?: ReportDocument
  heading?: ReportDocument
  replaced?: Partial<Record<'detail' | 'heading', string[]>>
}
export type PatternTemplates = AreaTemplates & { areas?: Record<string, AreaTemplates> }
export type CompositionProject<Audit = unknown> = {
  data: CompositionData
  audit: Audit[]
  assets: Blob[]
  ruleReports?: Record<string, AreaTemplates>
  templates?: Record<string, PatternTemplates>
  insertion?: { before: number; file: ReportReference }
}

export function assembleComposition(input: SheetObservation[]): CompositionData {
  const data: CompositionData = { patterns: {}, sections: [] }
  let start = 0
  while (start < input.length) {
    const first = input[start]!.master
    const width = first.width - (first.margins?.left ?? 0) - (first.margins?.right ?? 0)
    const height = first.height - (first.margins?.top ?? 0) - (first.margins?.bottom ?? 0)
    let end = start + 1
    while (end < input.length) {
      const next = input[end]!.master
      if (first.width !== next.width || first.height !== next.height || first.columns !== next.columns ||
        first.rows !== next.rows || first.order !== next.order) break
      // Opposite margins may alternate, but the same pattern must have
      // the same printable cell dimensions on both sides of a spread.
      const w = next.width - (next.margins?.left ?? 0) - (next.margins?.right ?? 0)
      const h = next.height - (next.margins?.top ?? 0) - (next.margins?.bottom ?? 0)
      if (Math.abs(width - w) > Number.EPSILON * first.width * 2 ||
        Math.abs(height - h) > Number.EPSILON * first.height * 2) break
      const previous = input[end - 1]!
      if (JSON.stringify(next.rowWeights) !== JSON.stringify(first.rowWeights) ||
        JSON.stringify(next.columnWeights) !== JSON.stringify(first.columnWeights)) break
      if (JSON.stringify(next.reserved) !== JSON.stringify(first.reserved)) break
      if (!previous.records.some(r => r.heading) && !input[start]!.records.some(r => r.heading) &&
        previous.records.reduce((used, record) => {
          const span = record.placement?.columnSpan ?? 1
          return used + (span === 'all' ? first.columns : span)
        }, first.reserved?.length ?? 0) < first.columns * first.rows) break
      const side = input[start + (end - start) % 2]!.master
      if (end > start + 1 && JSON.stringify(next.margins) !== JSON.stringify(side.margins)) break
      end++
    }
    const id = 'pattern' + (data.sections.length + 1)
    const { pattern, section } = inferPageSection(input.slice(start, end), id, start + 1)
    data.patterns[id] = pattern
    data.sections.push(section)
    start = end
  }
  return data
}

export async function packAssets(assets: SheetAssets): Promise<Blob> {
  // A page may contain hundreds of runs sharing a few embedded fonts.
  // Encode each dictionary once and restore its identity before layout.
  const fonts: PdfSourceTextRunDef['font'][] = []
  const indices = new Map<PdfSourceTextRunDef['font'], number>()
  const json = JSON.stringify({ ...assets, fonts }, function (key, value) {
    if (key === 'textRun' && value && typeof value.font === 'object') {
      let index = indices.get(value.font)
      if (index === undefined) {
        index = fonts.length
        indices.set(value.font, index)
        fonts.push(value.font)
      }
      return { ...value, font: index }
    }
    return encodeTemplateValue(key, value)
  })
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).blob()
}

export async function unpackAssets(blob: Blob): Promise<SheetAssets> {
  const text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  const runs: PdfSourceTextRunDef[] = []
  const { designs, images, fonts } = JSON.parse(text, function (key, value) {
    if (key === 'textRun' && value && typeof value.font === 'number') runs.push(value)
    return decodeTemplateValue(key, value)
  }) as SheetAssets & { fonts: PdfSourceTextRunDef['font'][] }
  for (const run of runs) {
    const index: unknown = run.font
    if (typeof index !== 'number' || !fonts[index]) throw new Error('Unknown embedded font')
    run.font = fonts[index]
  }
  return { designs, images }
}

export function validateComposition(project: CompositionProject) {
  for (const id of Object.keys(project.templates ?? {})) {
    if (!Object.prototype.hasOwnProperty.call(project.data.patterns, id)) throw new Error('Unknown pattern: ' + id)
    const areas = project.data.patterns[id]!.areas
    const templates = project.templates![id]!
    if (areas && (templates.detail || templates.heading || templates.replaced)) throw new Error('Unassigned pattern template: ' + id)
    for (const name of Object.keys(project.templates![id]!.areas ?? {})) {
      if (!areas?.some(area => area.id === name)) throw new Error('Unknown pattern area: ' + name)
    }
  }
  const pages = paginateComposition(placementPreview(project).data)
  if (!pages.length) {
    // Filters may leave a valid design with no printable rows.
    const { sections, patterns } = project.data
    if (!sections.length || sections.some(s => hasCompositionRecords(s) && hasCompositionRecords(catalogSection(s, patterns)))) {
      throw new Error('No pages')
    }
    for (let i = 0; i < project.data.sections.length; i++) compositionDefinition(project, i)
  }
  const insertion = project.insertion
  if (insertion && (!Number.isInteger(insertion.before) || insertion.before < 1 || insertion.before > pages.length)) {
    throw new Error('Report insertion outside the layout')
  }
  return pages
}

// One length-indexed JSON header and independently compressed page resources.
// Individual pages can be opened without expanding the entire publication.
export function saveComposition(project: CompositionProject): Blob {
  const fitted = project.data.sections.some(s => hasIndependentEdges(s.offset))
  const extended = project.data.sections.some(section => section.rules?.flow ||
    section.records.some(row => row.groupedText) || section.furniture.some(row => row.groupedText) ||
    Object.values(section.areaRecords ?? {}).some(rows => rows.some(row => row.groupedText)))
  return packLayoutArchive(extended ? 0x54535035 : fitted ? 0x54535033 : 0x54535031, {
    data: project.data, templates: project.templates, insertion: project.insertion, audit: project.audit,
  }, project.assets)
}

export async function openComposition<Audit = unknown>(file: Blob): Promise<CompositionProject<Audit>> {
  const archive = await readLayoutArchive<Audit>(file)
  if (archive.version !== 0x54535031) throw new Error('Invalid page composition')
  return readComposition(archive)
}

export function readComposition<Audit>(archive: LayoutArchive<Audit>): CompositionProject<Audit> {
  const { assets, audit } = archive
  const { data, templates, insertion } = archive.header as Omit<CompositionProject<Audit>, 'assets' | 'audit'>
  for (const pair of Object.values(templates ?? {})) {
    for (const template of [pair, ...Object.values(pair.areas ?? {})]) {
      if (template.detail) template.detail = normalizeTemplate(template.detail)
      if (template.heading) template.heading = normalizeTemplate(template.heading)
    }
  }
  const project = { data, audit, assets, templates, insertion }
  validateComposition(project)
  return project
}

function compilePair(templates: AreaTemplates) {
  return {
    linked: templates.linked,
    replaced: templates.replaced,
    detail: templates.detail && compileReportDocument(normalizeTemplate(templates.detail)),
    heading: templates.heading && compileReportDocument(normalizeTemplate(templates.heading)),
  }
}

export async function materializeComposition(project: CompositionProject, data: CompositionData = project.data, only?: number | CompositionPage): Promise<PageComposition> {
  const result: PageComposition = { patterns: { ...data.patterns }, sections: data.sections, images: {}, designs: {} }
  if (project.ruleReports) result.ruleReports = Object.fromEntries(Object.entries(project.ruleReports).map(([id, pair]) => [id, compilePair(pair)]))
  for (const [id, templates] of Object.entries(project.templates ?? {})) {
    const pattern = data.patterns[id]!
    if (pattern.areas) {
      const areas = pattern.areas.map(area => {
        const pair = templates.areas?.[area.id]
        return pair ? { ...area, content: compilePair(pair) } : area
      })
      result.patterns[id] = { ...pattern, areas }
    } else {
      result.patterns[id] = { ...pattern, content: compilePair(templates) }
    }
  }
  if (data.sections.some(s => s.records.some(r => r.design === 'blank'))) {
    result.designs.blank = { fields: {}, elements: [], styles: [] }
  }
  const selected = new Set<number>()
  if (only !== undefined) {
    const page = typeof only === 'number' ? paginateComposition(data)[only] : only
    if (!page) throw new Error('Page outside composition')
    for (const item of page.items) selected.add(Number((item.repeatDesign ?? item.record.design).split('_')[0]))
    if (page.furniture) selected.add(Number(page.furniture.design.split('_')[0]))
  }
  for (let i = 0; i < project.assets.length; i++) {
    if (only !== undefined && !selected.has(i)) continue
    const assets = await unpackAssets(project.assets[i]!)
    Object.assign(result.designs, assets.designs)
    Object.assign(result.images, assets.images)
  }
  return result
}

export function emptyLayout<Audit = unknown>(width: number, height: number, columns: number, rows: number): CompositionProject<Audit> {
  const master = { width, height, columns, rows }
  return {
    data: {
      patterns: { pattern1: { master, keep: 0, repeat: false, spacing: 'compact' } },
      sections: [{ pattern: 'pattern1', records: [], furniture: [] }],
    },
    assets: [], audit: [],
  }
}

export function hasCompositionRecords(section: PageSection): boolean {
  return section.records.length > 0 || Object.values(section.areaRecords ?? {}).some(records => records.length > 0)
}

// Unbound slots only exist in the editor. The archive and print input stay empty.
export function placementPreview<Audit = unknown>(project: CompositionProject<Audit>): CompositionProject<Audit> {
  const { sections, patterns } = project.data
  if (sections.length !== 1 || hasCompositionRecords(sections[0]!)) return project
  const section = sections[0]!
  const pattern = patterns[section.pattern]!
  if (pattern.areas) {
    areaPlan(pattern, section)
    const sample: PageSection = { ...section, areaRecords: {} }
    const areas = pattern.areas.map(area => {
      const cells = areaSlots(area).map(() => ({ design: 'blank', values: {} }))
      if (area.source.type === 'main') {
        sample.records = cells
        return area
      }
      sample.areaRecords![area.id] = cells
      return { ...area, source: { type: 'independent' as const } }
    })
    return { ...project, data: { patterns: { ...patterns, [section.pattern]: { ...pattern, areas } }, sections: [sample] } }
  }
  const { rows, columns } = pattern.master
  const records = Array.from({ length: rows * columns }, () => ({ design: 'blank', values: {} }))
  return { ...project, data: { patterns, sections: [{ ...sections[0]!, records }] } }
}

// Use actual placement decisions and measured heights. A record that continued
// into another area must never be rendered in the box it could not fit.
function measuredSample(sheet: CompositionPage, sectionIndex: number, pages: readonly CompositionPage[]) {
  const areas = new Map<string | undefined, CompositionPage['items']>()
  for (const page of pages) {
    for (const item of page.items) {
      if ((item.sectionIndex ?? page.sectionIndex) !== sectionIndex || (item.pattern ?? page.pattern) !== sheet.pattern) continue
      const x = item.sectionOrigin?.x ?? page.master.margins?.left ?? 0
      const y = item.sectionOrigin?.y ?? page.master.margins?.top ?? 0
      let cells = areas.get(item.area)
      if (!cells) areas.set(item.area, cells = [])
      cells.push({ area: item.area, row: item.row, column: item.column, columnSpan: item.columnSpan, width: item.width, height: item.height,
        x: item.x - x + (sheet.master.margins?.left ?? 0), y: item.y - y + (sheet.master.margins?.top ?? 0),
        record: item.record, repeated: item.repeated, repeatDesign: item.repeatDesign })
    }
    if (areas.size) break
  }
  // Retain editable empty frames for every area skipped by the flow.
  const items: CompositionPage['items'] = []
  for (const slot of sheet.items) {
    const placed = areas.get(slot.area)
    if (placed) {
      if (!items.length || items[items.length - 1]!.area !== slot.area) {
        for (const item of placed) items.push(item)
      }
    } else {
      slot.record.vacant = true
      items.push(slot)
    }
  }
  return items
}

/** One design sheet per section on the base master. Pass the physical sheets
 * from paginateLayout for mixed documents with standalone report pages. */
export function compositionDefinition(project: CompositionProject, sectionIndex: number, printed?: readonly CompositionPage[]): CompositionPage {
  const section = project.data.sections[sectionIndex]
  if (!section) throw new RangeError('Unknown composition section')
  const id = section.pattern
  const pattern = project.data.patterns[id]!
  const offset = section.offset
  const measured = section.rules?.flow?.fitReports?.length
  const sample = measured ? { ...section, records: [], areaRecords: {} } : section
  const data = {
    patterns: { [id]: { ...pattern, right: undefined, left: undefined } },
    sections: [{ ...sample, offset: offset && { x: offset.x, y: offset.y, endX: offset.endX, endY: offset.endY },
      rules: undefined, start: 'page' as const }],
  }
  const pages = paginateComposition(placementPreview({ ...project, data }).data)
  const sheet = pages.find(page => page.items.length)
  if (!sheet) throw new Error('No placements in composition definition')
  if (measured) sheet.items = measuredSample(sheet, sectionIndex, printed ?? paginateComposition(project.data))
  return { ...sheet, number: sectionIndex + 1, sectionIndex }
}

// Only materialize the selected design. Unedited fields retain their native
// paths and image resources in the compressed source, not in the header.
export async function compositionFieldElements(project: CompositionProject, design: string, replaced: readonly string[] = []) {
  const assets = await unpackAssets(project.assets[Number(design.split('_')[0])]!)
  const original = assets.designs[design]!
  return extractReportFields(original, replaced)
}

function extractReportFields(original: SheetAssets['designs'][string], replaced: readonly string[]) {
  const fields = sourceFields(original)
  if (original.textGroups) {
    const byPath = new Map(fields.map(field => [field.path, field]))
    for (const { paths } of Object.values(original.textGroups)) {
      const first = byPath.get(paths[0]!)!
      for (let i = 1; i < paths.length; i++) {
        const next = byPath.get(paths[i]!)!
        const right = Math.max(first.x + first.width, next.x + next.width)
        const bottom = Math.max(first.y + first.height, next.y + next.height)
        first.x = Math.min(first.x, next.x)
        first.y = Math.min(first.y, next.y)
        first.width = right - first.x
        first.height = bottom - first.y
      }
    }
  }
  const styles = new Map(original.styles.map(style => [style.name, style]))
  const result = []
  for (const field of fields) {
    const { name, x, y, width, height, element } = field
    const group = original.textGroups?.[name]
    if (group && field.path !== group.paths[0] || replaced.includes(name)) continue
    const image = element.type === 'image'
    const item = createDefaultElement('source_' + name, image ? 'image' : 'textField', x, y, width, height)
    if (image) {
      item.sourceExpression = 'field.' + name
      item.lockAspectRatio = false
      item.sourceRect = element.sourceRect ?? null
      item.style.rotation = element.rotation ?? 0
      item.style.opacity = element.opacity ?? 1
      item.scaleMode = element.scaleMode ?? 'fillFrame'
      item.importedPdfRenderState = { common: { blendMode: element.blendMode }, imagePlacement: field.imagePlacement,
        image: { interpolate: element.interpolate } }
    } else {
      item.expression = 'field.' + name
      item.style.padding = { left: 0, right: 0, top: 0, bottom: 0 }
      item.style.fontSize = field.size
      item.style.vAlign = 'middle'
      item.wrap = false
      item.shrinkToFit = true
      if (element.type === 'path') {
        item.height = Math.max(height, field.size)
        if (typeof element.fill === 'string') item.style.forecolor = element.fill
        else if (element.fill?.type === 'pdfSpecialColor') item.style.forecolor = element.fill.displayColor
        item.style.opacity = (element.opacity ?? 1) * (element.fillOpacity ?? 1)
      }
      if (element.type === 'staticText') {
        let name = element.style
        const chain = []
        const seen = new Set<string>()
        while (name) {
          if (seen.has(name)) throw new Error('Circular source style: ' + name)
          seen.add(name)
          const style = styles.get(name)
          if (!style) throw new Error('Unknown source style: ' + name)
          chain.push(style)
          name = style.parentStyle
        }
        for (const style of chain.reverse()) {
          if (style.fontSize !== undefined) item.style.fontSize = style.fontSize
          if (style.fontFamily !== undefined) item.style.fontFamily = style.fontFamily
          if (style.forecolor !== undefined) item.style.forecolor = style.forecolor
          if (style.bold !== undefined) item.style.bold = style.bold
          if (style.italic !== undefined) item.style.italic = style.italic
        }
        if (element.forecolor) item.style.forecolor = element.forecolor
        item.style.rotation = element.rotation ?? 0
      }
    }
    result.push({ name, item })
  }
  return result
}

export function compositionAreas(project: CompositionProject, id: string): CompositionArea[] {
  const pattern = project.data.patterns[id]!
  if (pattern.areas) return pattern.areas
  const { margins, width, height, ...grid } = pattern.master
  const x = margins?.left ?? 0
  const y = margins?.top ?? 0
  return [{ ...grid, id: 'A', source: { type: 'main' }, x, y,
    width: width - x - (margins?.right ?? 0), height: height - y - (margins?.bottom ?? 0),
    content: pattern.content }]
}

export function fitCompositionTemplate(document: ReportDocument, width: number, height: number): ReportDocument {
  const settings = document.pageSettings
  if (settings.width === width && settings.height === height) return document
  return {
    ...document,
    pageSettings: { ...settings, size: 'custom', width, height, columnWidth: width, orientation: width >= height ? 'landscape' : 'portrait' },
    bands: document.bands.map(band => band.type === 'detail' && band.height === settings.height ? { ...band, height } : band),
  }
}

// An editor works on the fitted cell. Restore the definition's own paper
// and full-height bands unless the editor explicitly changed their sizes.
export function applyCompositionEdit(original: ReportDocument, edited: ReportDocument, width: number, height: number): ReportDocument {
  const fitted = fitCompositionTemplate(original, width, height)
  if (fitted === original) return edited
  const settings = { ...edited.pageSettings }
  for (const key of ['size', 'width', 'height', 'columnWidth', 'orientation'] as const) {
    if (settings[key] === fitted.pageSettings[key]) Object.assign(settings, { [key]: original.pageSettings[key] })
  }
  const bands = edited.bands.map(band => {
    if (band.type !== 'detail' || band.height !== height) return band
    const before = original.bands.find(prev => prev.id === band.id)
    return before?.height === original.pageSettings.height ? { ...band, height: before.height } : band
  })
  return { ...edited, pageSettings: settings, bands }
}

export function setCompositionAreas<Audit>(project: CompositionProject<Audit>, id: string, areas: CompositionArea[]): CompositionProject<Audit> {
  const { patterns, sections } = project.data
  const { content, ...pattern } = patterns[id]!
  const data = { sections, patterns: { ...patterns, [id]: { ...pattern, areas } } }
  const pair = project.templates?.[id]
  const next = { ...project, data }
  if (pair) {
    const entries = { ...pair.areas }
    const plan = areaPlan(data.patterns[id]!, sections.find(section => section.pattern === id)!)
    for (const area of plan.areas) {
      const source = area.source
      const inherited = !pattern.areas && source.type === 'main' ? pair :
        source.type === 'continue' && !pattern.areas?.some(a => a.id === area.id) ? entries[source.from] : undefined
      const original = entries[area.id] ?? inherited
      if (!original) continue
      const { width, height } = areaSlots(area)[0]!
      const resized = { ...original }
      if (original.detail && !original.reportIds?.detail) resized.detail = fitCompositionTemplate(original.detail, width, height)
      if (original.heading && !original.reportIds?.heading) resized.heading = fitCompositionTemplate(original.heading, width, height)
      entries[area.id] = resized
    }
    next.templates = { ...project.templates, [id]: { areas: entries } }
  }
  validateComposition(next)
  return next
}

/** Reassign the original marks on a single imported sheet without moving them. */
export async function regroupCompositionPage<Audit>(project: CompositionProject<Audit>, sectionIndex: number,
  areas: CompositionArea[], analysis: PageAnalysis): Promise<CompositionProject<Audit>> {
  const section = project.data.sections[sectionIndex]!
  const id = section.pattern
  if (section.rules || project.data.patterns[id]!.areas || project.templates?.[id] || section.furniture.length !== 1 ||
      section.records.some(r => r.heading || r.placement) || areas.some(a => a.source.type !== 'main' && a.source.type !== 'continue')) {
    throw new Error('Expected a single unmodified detail page')
  }
  const next = setCompositionAreas(project, id, areas)
  const count = areas.reduce((total, area) => total + areaSlots(area).length, 0)
  const cells = Array.from({ length: count }, () => ({ design: 'blank', values: {} }))
  const oldPages = paginateComposition({ patterns: project.data.patterns, sections: [section] })
  const pages = paginateComposition({ patterns: next.data.patterns, sections: [{ ...section, records: cells }] })
  if (oldPages.length !== 1 || pages.length !== 1) throw new Error('Expected a single source and destination page')
  const prefix = section.furniture[0]!.design.split('_')[0]!
  const index = Number(prefix)
  for (const other of project.data.sections) {
    if (other === section) continue
    for (const list of [other.records, other.furniture, ...Object.values(other.areaRecords ?? {})]) {
      for (const row of list) {
        if ([row.design, ...Object.values(row.repeatDesigns ?? {})].some(key => key.startsWith(prefix + '_'))) {
          throw new Error('Shared page resource')
        }
      }
    }
  }
  const { designs, images } = await unpackAssets(project.assets[index]!)
  const direct = section.records.some(r => designs[r.design]!.directFields)
    ? new Map<import('../types/template.js').ElementDef, { name: string; group: number; order: number }>() : undefined
  const elements = sourceArtwork(oldPages[0]!, designs, prefix, direct)
  const styles = designs[section.furniture[0]!.design]!.styles
  const result = extractCells({ ...oldPages[0]!.master, elements, images, styles }, direct ? { ...analysis, fields: [] } : analysis, prefix, pages[0]!.items, direct)
  next.assets = project.assets.slice()
  next.assets[index] = await packAssets({ designs: result.designs, images })
  next.data.sections = project.data.sections.slice()
  next.data.sections[sectionIndex] = { ...section, records: result.records, furniture: [result.furniture] }
  validateComposition(next)
  return next
}

export function areaDataSource(data: CompositionData, sectionIndex: number, areaId: string, patternId?: string): CompositionArea {
  const section = data.sections[sectionIndex]!
  const pattern = data.patterns[patternId ?? section.pattern]!
  const { areas } = areaPlan(pattern, section)
  let area = areas.find(a => a.id === areaId)
  if (!area) throw new Error('Unknown area: ' + areaId)
  while (area.source.type === 'continue') {
    const prior: string = area.source.from
    area = areas.find(a => a.id === prior)!
  }
  return area
}

export async function bindLayoutRows<Audit = unknown>(project: CompositionProject<Audit>, sectionIndex: number, input: unknown, prototype: PageRecord, areaId?: string,
  remeasure?: (updated: CompositionProject<Audit>) => Promise<CompositionProject<Audit>>): Promise<CompositionProject<Audit>> {
  const rows = layoutRows(input)
  const sections = project.data.sections.slice()
  const section = sections[sectionIndex]!
  const target = areaId === undefined ? undefined : areaDataSource(project.data, sectionIndex, areaId)
  const own = target?.source.type === 'independent'
  if (target && !own && target.source.type !== 'main') throw new Error('Bind data on the source area')
  const previous = own ? section.areaRecords?.[target!.id] ?? [] : section.records
  if (previous.some(record => record.heading)) throw new Error('Grouped data requires the complete section JSON')
  // Empty definition slots represent geometry, not a withdrawn source row.
  if (prototype.vacant) {
    const detail = previous.find(row => !row.vacant)
    if (detail) prototype = detail
  }
  let required: string[] = []
  if (prototype.design !== 'blank') {
    const index = Number(prototype.design.split('_')[0])
    const resources = await unpackAssets(project.assets[index]!)
    required = Object.values(resources.designs[prototype.design]!.fields)
  }
  if (previous.some(row=>row.locks?.length)) throw new Error('Release fixed placements before replacing the dataset')
  // Only the original data definition owns reusable row metadata.
  const original = previous.find(row => row.values === (prototype.sourceValues ?? prototype.values))
  const { vacant, revision, locks, fitCells, fit, decisions, sourceValues, measuredByWidth, report, ...base } = original ?? prototype
  const records = rows.map(values => ({ ...base, values }))
  sections[sectionIndex] = own
    ? { ...section, areaRecords: { ...section.areaRecords, [target!.id]: records } }
    : { ...section, records }
  const data = { ...project.data, sections }
  const updated = { ...project, data }
  if (!own && !remeasure && (section.cells || section.measured || section.fitted))
    throw new Error('Recompute layout measurements when replacing measured rows')
  const result = remeasure ? await remeasure(updated) : updated
  const pages = validateComposition(result)
  if (required.length) {
    const changed = new Set(records.map(row=>row.values))
    const pair = project.templates?.[section.pattern]
    for (const page of pages) {
      for (const item of page.items) {
        if (!changed.has(item.record.sourceValues ?? item.record.values)) continue
        const replaced = (item.area === undefined ? pair : pair?.areas?.[item.area])?.replaced?.detail
        for (const name of required) {
          if (!replaced?.includes(name) && typeof item.record.values[name] !== 'string') {
            throw new Error('Missing text or image reference: ' + name)
          }
        }
      }
    }
  }
  return result
}


/** The caller resolves external report references and supplies their data and resources. */
export async function composeProject(project: CompositionProject, font: string, options?: CreateReportOptions,
  resolve?: (file: ReportReference) => ReportBookInput | Promise<ReportBookInput>) {
  const insertion = project.insertion
  if (!insertion) return composePages(await materializeComposition(project), font, options)
  if (!resolve) throw new Error('A report resolver is required for this insertion')
  const report = await resolve(insertion.file)
  return composePages(await materializeComposition(project), font, options, [{ index: insertion.before - 1, report }])
}

/** Insert a data-backed pattern without changing the existing section's template. */
export async function insertCompositionSection<Audit>(project: CompositionProject<Audit>, after: number,
  settings: { columns: number; rows: number; start: 'after' | 'page'; gap: number }, input: unknown) {
  const sections = project.data.sections.slice()
  const patterns = { ...project.data.patterns }
  const { width, height, margins } = patterns[sections[after]!.pattern]!.master
  let number = sections.length + 1
  while (patterns['pattern' + number]) number++
  const pattern = 'pattern' + number
  const { columns, rows, start, gap } = settings
  patterns[pattern] = { master: { width, height, margins, columns, rows }, keep: 0, repeat: false, spacing: 'compact' }
  sections.splice(after + 1, 0, { pattern, start, gap, records: [], furniture: [] })
  return bindLayoutRows({ ...project, data: { patterns, sections } }, after + 1, input, { design: 'blank', values: {} })
}

/** Compare field bindings, style and geometry without conflating per-listing artwork. */
export async function commonReportFields(project: CompositionProject, pattern: string, area?: string, tolerance = 0) {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new RangeError('Invalid field tolerance')
  const differences = new Map<string, number>()
  const designs = new Set<string>()
  let count = 0
  for (const sheet of paginateComposition(project.data)) for (const item of sheet.items) {
    if ((item.pattern ?? sheet.pattern) !== pattern || item.area !== area || item.record.heading || item.record.vacant) continue
    count++
    designs.add(item.record.design)
  }
  const common = new Map<string, ReturnType<typeof extractReportFields>[number]>()
  const excluded = new Set<string>()
  let first = true
  let index = -1
  let sheet: SheetAssets | undefined
  for (const design of designs) {
    const source = Number(design.split('_')[0])
    if (design !== 'blank' && index !== source) {
      sheet = await unpackAssets(project.assets[source]!)
      index = source
    }
    const fields = design === 'blank' ? [] : extractReportFields(sheet!.designs[design]!, [])
    const names = new Set<string>()
    for (const field of fields) {
      const { name, item } = field
      if (names.has(name)) excluded.add(name)
      names.add(name)
      if (first) common.set(name, field)
      else {
        const reference = common.get(name)?.item
        if (!reference) { excluded.add(name); continue }
        const { x, y, width, height, ...style } = item
        const { x: a, y: b, width: w, height: h, ...base } = reference
        const delta = Math.max(Math.abs(a - x), Math.abs(b - y), Math.abs(width - w), Math.abs(height - h))
        differences.set(name, Math.max(differences.get(name) ?? 0, delta))
        if (delta > tolerance || JSON.stringify(style) !== JSON.stringify(base)) excluded.add(name)
      }
    }
    for (const name of common.keys()) if (!names.has(name)) excluded.add(name)
    first = false
  }
  const pair = project.templates?.[pattern]
  for (const name of (area ? pair?.areas?.[area] : pair)?.replaced?.detail ?? []) excluded.add(name)
  return { count, differences, fields: [...common.values()].filter(f => !excluded.has(f.name)), excluded: [...excluded] }
}
