import { graphemeClusters } from './grapheme-break.js'
import { measurementFonts, fitTemplate, type FitCells, type CellMetrics, type FitSource } from './report-fit.js'
import { paginateFlow } from './flow-pages.js'
import { catalogSection, type CatalogRules } from './catalog.js'
import { areaTop, paginateAreas, type CompositionArea } from './composition-areas.js'
import { createReportBook, type ResolvedSubreportTemplate, type ReportBookPart, type ReportBookInput, type CreateReportOptions } from './engine.js'
import { layoutGridFlow, type GridItem, type GridMaster, type GridPage } from './grid.js'
import type { ElementDef, ReportTemplate, StyleDef } from '../types/template.js'
import type { RenderDocument } from '../types/render.js'

export type PagePattern = {
  areas?: CompositionArea[]
  content?: { linked?: Partial<Record<'detail' | 'heading', { id: string; options?: CreateReportOptions }>>; detail?: ReportTemplate; heading?: ReportTemplate; replaced?: Partial<Record<'detail' | 'heading', string[]>> }
  master: GridMaster
  left?: GridMaster
  right?: GridMaster
  keep: number
  repeat: boolean
  spacing: 'compact' | 'holes' | 'facing' | 'facing-left'
}

export interface PageRecord {
  /** The source design binds multiple text runs to one field. */
  groupedText?: true
  report?: string
  generated?: boolean
  decisions?: number[]
  locks?: { section:string; page:number; row:number; column:number; area?:string; pattern:string }[]
  fitCells?: FitCells
  fit?: CellMetrics
  measuredByWidth?: Record<string,number>
  sourceValues?: Record<string, unknown>
  variant?: string
  revision?: import('../document/revision.js').RevisionSource
  vacant?: boolean
  design: string
  values: Record<string, unknown>
  heading?: boolean
  /** Repeated heading artwork by zero-based sheet within this section. */
  repeatDesigns?: Record<number, string>
  placement?: GridItem
}

export interface PageDesign {
  elements: ElementDef[]
  /** Keys are paths into the element tree, including enclosing frames. */
  fields: Record<string, string>
  styles: StyleDef[]
  /** Ordered source runs for a single editable text value. */
  textGroups?: Record<string, { paths: string[]; pieces: string[] }>
  /** Semantic names were attached directly to the source elements. */
  directFields?: boolean
  /** Depth-first paint positions in the source page, including shared frames. */
  paint?: { source: string; indices: number[] }
}

type Offset = { x: number; y: number; endX?: number; endY?: number }

export interface PageSection {
  /** Edge shifts in points. Omitted far edges follow the origin (translation). */
  offset?: Offset & { left?: Offset; right?: Offset }
  rules?: CatalogRules
  measured?: number[]
  [measurementFonts]?: import('./engine.js').FontMap
  cells?: FitCells[]
  fitSources?: Record<string,FitSource>
  fitBindings?: Record<string,string>
  fitted?: Record<string,number>[]
  sectionId?: string
  start?: 'page' | 'after'
  gap?: number
  pattern: string
  records: PageRecord[]
  areaRecords?: Record<string, PageRecord[]>
  furniture: PageRecord[]
}

export interface PageComposition {
  ruleReports?: Record<string, NonNullable<PagePattern['content']>>
  patterns: Record<string, PagePattern>
  sections: PageSection[]
  designs: Record<string, PageDesign>
  images: Record<string, Uint8Array>
}

export interface CompositionPage {
  decision?: number
  pattern?: string
  master: GridMaster
  number: number
  furniture?: PageRecord
  sectionIndex?: number
  items: {
    /** The owning section's printable origin when two sections share a sheet. */
    sectionOrigin?: { x: number; y: number }
    /** Resolved span in the owning grid, including full-width placements. */
    columnSpan?: number
    pattern?: string; sectionIndex?: number; area?: string; record: PageRecord; x: number; y: number; width: number; height: number; row: number; column: number; repeated?: true; repeatDesign?: string
  }[]
}

function penalty(page: GridPage<PageRecord>, last: boolean, spacing: PagePattern['spacing']): number {
  if (last || !page.items[0]?.repeated) return 0
  const { rows, columns, order, direction } = page.master
  let used = 0
  let occupied = 0
  for (const item of page.items) {
    const column = direction === 'rtl' ? columns - item.column - item.columnSpan : item.column
    used = Math.max(used, order === 'column'
      ? (column + item.columnSpan - 1) * rows + item.row + item.rowSpan
      : (item.row + item.rowSpan - 1) * columns + column + item.columnSpan)
    occupied += item.columnSpan * item.rowSpan
  }
  const tail = rows * columns - used
  if (tail === 0) return 0
  return used - occupied + (spacing === (page.side === 'right' ? 'facing' : 'facing-left') ? tail : 0)
}

/** Recalculate heading links after every insertion, deletion or move. */
export function paginateSection(pattern: PagePattern, records: PageRecord[], first = 1): GridPage<PageRecord>[] {
  if (pattern.areas) throw new Error('Use paginateComposition for a multi-area pattern')
  return sectionGrids(pattern, records, first)
}

function sectionGrids(pattern: PagePattern, records: PageRecord[], first: number, chain?: CompositionArea[], openingBottom?: number, openingCapacity?: number) {
  if (!Number.isSafeInteger(pattern.keep) || pattern.keep < 0) throw new RangeError('Invalid heading count')
  const links = new Set<number>()
  for (let i = 0; i < records.length; i++) {
    if (!records[i]!.heading) continue
    if (i + 1 === records.length || records[i + 1]!.heading) throw new Error('Heading has no records')
    for (let j = i; j < i + pattern.keep && j + 1 < records.length && !records[j + 1]!.heading; j++) links.add(j)
  }
  const master = (first % 2 ? pattern.right : pattern.left) ?? pattern.master
  const limits = openingBottom === undefined ? undefined :
    chain ? chain.map(a => openingBottom - areaTop(pattern, a, master)) : [openingBottom]
  return layoutGridFlow(records, {
    rowSizing: records.some(r => r.placement?.height !== undefined) ? 'content' : 'fixed',
    master: chain ? number => chain[(number - first) % chain.length]! : pattern.master,
    left: chain ? undefined : pattern.left, right: chain ? undefined : pattern.right,
    startPageNumber: first, pagination: !limits && chain && !links.size && !pattern.repeat && pattern.spacing === 'compact' ? 'auto' : 'compact',
    pagePenalty: pattern.spacing === 'compact' ? undefined : (page, last) => penalty(page, last, pattern.spacing),
    item(record, i) {
      const item = { ...record.placement }
      if (record.heading) item.repeatHeader = pattern.repeat
      if (links.has(i)) {
        const single = chain ? chain.some(a => (a.order === 'column' ? a.rows : a.columns) === 1)
          : (pattern.master.order === 'column' ? pattern.master.rows : pattern.master.columns) === 1
        item.keepWithNext = record.heading && (record.placement?.columnSpan || record.placement?.rowSpan || single) ? 'page' : 'track'
      }
      return item
    },
  }, chain?.length ?? 1, limits && { limits, capacity: openingCapacity, minimum: records[0]?.heading ? 2 : 1 })
}

export function positionPattern(pattern: PagePattern, offset: PageSection['offset']): PagePattern {
  if (!offset) return pattern
  function move(grid: GridMaster, { x, y, endX = x, endY = y }: Offset): GridMaster {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(endX) || !Number.isFinite(endY)) throw new RangeError('Invalid pattern offset')
    const m = grid.margins
    return { ...grid, margins: {
      left: (m?.left ?? 0) + x, right: (m?.right ?? 0) - endX,
      top: (m?.top ?? 0) + y, bottom: (m?.bottom ?? 0) - endY,
    } }
  }
  const { x, y } = offset
  const master = move(pattern.master, offset)
  const left = pattern.left || offset.left ? move(pattern.left ?? pattern.master, offset.left ?? offset) : undefined
  const right = pattern.right || offset.right ? move(pattern.right ?? pattern.master, offset.right ?? offset) : undefined
  if (!pattern.areas) return { ...pattern, master, left, right }

  // Explicit areas share one set of track sizes on both faces. When the
  // imported grid becomes areas, preserve their relative edges in its box.
  function scale(side: Offset) {
    const m = pattern.master.margins
    const w = pattern.master.width - (m?.left ?? 0) - (m?.right ?? 0)
    const h = pattern.master.height - (m?.top ?? 0) - (m?.bottom ?? 0)
    return { sx: side.endX === undefined ? 1 : 1 + (side.endX - side.x) / w,
      sy: side.endY === undefined ? 1 : 1 + (side.endY - side.y) / h }
  }
  const { sx, sy } = scale(offset)
  for (const side of [offset.left, offset.right]) {
    if (!side) continue
    const other = scale(side)
    if (Math.abs(other.sx - sx) > 1e-8 || Math.abs(other.sy - sy) > 1e-8) {
      throw new RangeError('Shared areas require the same size adjustments on both faces')
    }
  }
  const ox = pattern.master.margins?.left ?? 0
  const oy = pattern.master.margins?.top ?? 0
  return { ...pattern, master, left, right, areas: pattern.areas.map(a => ({ ...a,
    x: a.x + x + (a.x - ox) * (sx - 1), y: a.y + y + (a.y - oy) * (sy - 1),
    width: a.width * sx, height: a.height * sy })) }
}

export function paginateComposition(book: Pick<PageComposition, 'patterns' | 'sections'>, first = 1, fonts?: import('./engine.js').FontMap): CompositionPage[] {
  const result: CompositionPage[] = []
  for (const [sectionIndex, original] of book.sections.entries()) {
    const section = catalogSection(original, book.patterns)
    const definition = book.patterns[section.pattern]
    if (!definition) throw new Error('Unknown composition pattern: ' + section.pattern)
    const pattern = positionPattern(definition, section.offset)
    if (!pattern.areas && Object.keys(section.areaRecords ?? {}).length) throw new Error('Data without areas')
    const previous = result[result.length - 1]
    const gap = section.gap ?? 0
    if (!Number.isFinite(gap) || gap < 0) throw new RangeError('Invalid spacing before pattern')
    if (section.start !== undefined && section.start !== 'page' && section.start !== 'after') throw new Error('Invalid pattern start')
    const share = section.start === 'after' && previous && previous.master.width === pattern.master.width &&
      previous.master.height === pattern.master.height && !section.furniture.length
    const start = share ? previous.number : first + result.length
    const master = (start % 2 ? pattern.right : pattern.left) ?? pattern.master
    const top = pattern.areas ? Math.min(...pattern.areas.map(a => areaTop(pattern, a, master))) : master.margins?.top ?? 0
    let offset = 0
    let bottom: number | undefined
    if (share) {
      let edge = 0
      for (const item of previous.items) edge = Math.max(edge, item.y + item.height)
      offset = Math.max(0, edge + gap - top)
      bottom = master.height - Math.max(previous.master.margins?.bottom ?? 0, master.margins?.bottom ?? 0) - offset
    }
    const grid = section.rules?.group ? { ...pattern, keep: Math.max(1, pattern.keep) } : pattern
    const flow = section.rules?.flow
    const dynamic = flow && (section.records.some(r=>r.locks?.some(l=>l.section===section.sectionId)) || flow.fitReports?.length || flow.fitText || flow.groups?.length || flow.pages?.length || flow.details?.length || flow.pageFields || flow.sum || flow.multiple || flow.fill || flow.balance)
    const pages = dynamic ? paginateFlow(section, book.patterns, start, bottom, positionPattern, fonts ?? section[measurementFonts]) : pattern.areas
      ? paginateAreas(pattern, section, start, bottom, (records, chain, capacity) => sectionGrids(grid, records, start, chain, bottom, capacity))
      : sectionGrids(grid, section.records, start, undefined, bottom)
    const skipped = share && pages[0]?.items.length === 0 ? 1 : 0
    for (let i = 0; i < pages.length; i++) {
      const page: CompositionPage = { ...pages[i]!, pattern: dynamic ? (pages[i] as CompositionPage).pattern : section.pattern }
      page.sectionIndex = sectionIndex
      for (const heading of page.items) {
        if (heading.record.variant) heading.pattern = heading.record.variant
        if (!heading.repeated) continue
        const design = heading.record.repeatDesigns?.[i - skipped]
        if (design !== undefined) heading.repeatDesign = design
      }
      if (share && i === 0) {
        const sectionOrigin = { x: page.master.margins?.left ?? 0, y: (page.master.margins?.top ?? 0) + offset }
        for (const item of page.items) {
          previous.items.push({ ...item, sectionOrigin, pattern: item.pattern ?? page.pattern, sectionIndex, y: item.y + offset })
        }
        continue
      }
      const furniture = section.furniture[i]
      if (furniture) page.furniture = furniture
      result.push(page)
    }
  }
  return result
}

function styleKey(design: string, name: string): string {
  return design.length + ':' + design + name
}

export function sourceValue(design: PageDesign, record: PageRecord, path: string, name: string) {
  const value = record.values[name]
  if (typeof value !== 'string') throw new Error('Missing composition field: ' + name)
  const group = design.textGroups?.[name]
  if (!group) return value
  const part = group.paths.indexOf(path)
  if (part < 0) throw new Error('Unknown text fragment: ' + path)
  if (group.pieces.join('') === value) return group.pieces[part]!
  // Preserve run boundaries on shortening. Distribute growth by source capacity.
  const clusters = graphemeClusters(value)
  let start = 0, end = 0, total = 0
  for (let i = 0; i < group.pieces.length; i++) {
    if (i === part) start = total
    total += graphemeClusters(group.pieces[i]!).length
    if (i === part) end = total
  }
  const scale = Math.max(1, clusters.length / total)
  return clusters.slice(Math.round(start * scale), Math.round(end * scale)).join('')
}

function bind(elements: ElementDef[], record: PageRecord, design: PageDesign, prefix: string, styles: StyleDef[], font: string,
  replaced?: readonly string[], omitted?: Set<ElementDef>): ElementDef[] {
  const output: ElementDef[] = []
  for (let i = 0; i < elements.length; i++) {
    const source = elements[i]!
    const e = source.style ? { ...source, style: styleKey(record.design, source.style) } : source
    const path = prefix + i
    if (e.type === 'frame' && e.elements) {
      output.push({ ...e, elements: bind(e.elements, record, design, path + '.', styles, font, replaced, omitted) })
      continue
    }
    const name = design.fields[path]
    if (name === undefined) {
      output.push(e)
      continue
    }
    const replacedField = replaced?.includes(name)
    const value = replacedField ? undefined : sourceValue(design, record, path, name)
    if (value === undefined || (value === '' && design.textGroups?.[name])) {
      // Paint indices address the unfiltered source tree.
      if (omitted) { omitted.add(source); output.push(source) }
      continue
    }
    if (e.type === 'staticText') {
      const { actualText, ...text } = e
      output.push(design.textGroups?.[name] && value !== text.text
        ? { ...text, text: value, wrap: false, shrinkToFit: true } : { ...text, text: value })
    } else if (e.type === 'image') {
      if (value === e.source) output.push(e)
      else {
        const { pdfCmykJpeg, pdfSourceImage, ...image } = e
        output.push({ ...image, source: value })
      }
    } else if (e.type === 'path' && e.compositionText) {
      if (e.compositionText.value === value) {
        output.push(e)
      } else {
        const size = e.compositionText.size
        const style = '__composition_' + styles.length
        styles.push({ name: style, fontFamily: font, fontSize: size })
        if (e.fill && typeof e.fill !== 'string' && e.fill.type !== 'pdfSpecialColor') {
          throw new Error('Edited text requires a solid fill')
        }
        const text: ElementDef = {
          type: 'staticText', x: 0, y: 0, width: e.width, height: Math.max(e.height, size),
          text: value, style, vAlign: 'middle', wrap: false, shrinkToFit: true,
          opacity: (e.opacity ?? 1) * (e.fillOpacity ?? 1), blendMode: e.blendMode,
          forecolor: typeof e.fill === 'string' ? e.fill : e.fill?.displayColor,
        }
        output.push(e.affineTransform
          ? { type: 'frame', x: e.x, y: e.y, width: e.width, height: text.height, clip: false,
            affineTransform: e.affineTransform, elements: [text] }
          : { ...text, x: e.x, y: e.y })
      }
    } else throw new Error('Invalid composition binding: ' + path)
  }
  return output
}

interface Layer {
  element: ElementDef
  index: number
  children: Layer[] | null
}

// Joined fragments share the original group, clip and blend operation only
// when they occupy the same position after pagination.
function orderedLayers(layers: Layer[]): ElementDef[] {
  layers.sort((a, b) => a.index - b.index)
  const result: ElementDef[] = []
  const joined = new Set<Layer>()
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i]!
    if (joined.has(layer)) continue
    const element = layer.element
    if (element.type !== 'frame' || !layer.children) {
      result.push(element)
      continue
    }
    for (let j = i + 1; j < layers.length && layers[j]!.index === layer.index; j++) {
      const next = layers[j]!
      if (!next.children || joined.has(next)) continue
      if (Math.abs(element.x - next.element.x) > 1e-8 || Math.abs(element.y - next.element.y) > 1e-8) continue
      for (const child of next.children) layer.children.push(child)
      joined.add(next)
    }
    result.push({ ...element, elements: orderedLayers(layer.children) })
  }
  return result
}

function collectLayers(elements: ElementDef[], originals: ElementDef[], indices: number[], cursor: { value: number }, target: Layer[], omitted?: Set<ElementDef>): void {
  for (let i = 0; i < elements.length; i++) {
    const element = elements[i]!
    const original = originals[i]!
    const index = indices[cursor.value++]!
    if (omitted?.has(original)) continue
    const children: Layer[] = []
    if (element.type === 'frame' && element.elements) {
      if (original.type === 'frame' && original.elements) {
        collectLayers(element.elements, original.elements, indices, cursor, children, omitted)
      } else {
        // An edited text path can introduce a local transform wrapper.
        for (const child of element.elements) children.push({ element: child, index, children: [] })
      }
    }
    target.push({ element, index, children })
  }
}

// Reassemble an imported page before changing cell ownership. Never flatten
// edited bindings into the original artwork or discard additional data.
export function sourceArtwork(page: CompositionPage, designs: PageComposition['designs'], prefix: string,
  direct?: Map<ElementDef, { name: string; group: number; order: number; part?: number; count?: number }>) {
  const layers: Layer[] = []
  const used = new Set<string>()
  function add(record: PageRecord, x: number, y: number) {
    const design = designs[record.design]
    if (!design?.paint || design.paint.source !== prefix || used.has(record.design)) {
      throw new Error('Expected original page designs')
    }
    used.add(record.design)
    if (Object.keys(record.values).length !== (design.textGroups ? new Set(Object.values(design.fields)).size : Object.keys(design.fields).length)) throw new Error('Modified source fields')
    const elements = design.elements.map(e => ({ ...e, x: e.x + x, y: e.y + y }))
    for (const [path, name] of Object.entries(design.fields)) {
      let list = elements
      let value
      for (const index of path.split('.')) {
        const element: ElementDef = list[Number(index)]!
        if (direct && element.type !== 'frame' && !/^(text|image)(_[0-9]+)?$/.test(name)) {
          const [base, suffix] = name.split('_')
          const paths = design.textGroups?.[name]?.paths
          direct.set(element, { name: base!, group: used.size, order: suffix ? Number(suffix) : 1,
            part: paths?.indexOf(path), count: paths?.length })
        }
        if (element.type === 'frame') list = element.elements!
        else if (element.type === 'staticText') value = element.text
        else if (element.type === 'image') value = element.source
        else if (element.type === 'path') value = element.compositionText?.value
      }
      if (value !== sourceValue(design, record, path, name)) throw new Error('Modified source field: ' + name)
    }
    collectLayers(elements, design.elements, design.paint.indices, { value: 0 }, layers)
  }
  add(page.furniture!, 0, 0)
  for (const item of page.items) add(item.record, item.x, item.y)
  if (used.size !== Object.keys(designs).length) throw new Error('Incomplete source page')
  return orderedLayers(layers)
}

// Apply the actual cell dimensions after pagination, including spans,
// weighted columns and facing masters. Never resize the shared document.
function cellTemplate(template: ReportTemplate, width: number, height: number): ReportTemplate {
  const page = template.page
  if (page.width === width && page.height === height && !page.size) return template
  const details = template.bands.details?.map(band => band.height === page.height ? { ...band, height } : band)
  return {
    ...template,
    page: { ...page, size: undefined, orientation: undefined, width, height },
    bands: { ...template.bands, details },
  }
}

function compositionResources(images: PageComposition['images'], resources?: CreateReportOptions['resources']) {
  return { ...resources, images: resources?.images ? { ...resources.images, ...images } : images }
}

export function compositionPart(page: CompositionPage, book: Pick<PageComposition, 'designs' | 'images' | 'ruleReports'> & Partial<Pick<PageComposition, 'patterns'>>,
  font: string, options?: CreateReportOptions, reportOptions?: (id: string) => CreateReportOptions): ReportBookPart {
  const { width, height } = page.master
  const styles: StyleDef[] = []
  const layers = new Map<string, Layer[]>()
  const seen = new Set<string>()
  const pattern = page.pattern === undefined ? undefined : book.patterns?.[page.pattern]
  function contentOf(item: CompositionPage['items'][number]) {
    if (item.record.report) return book.ruleReports?.[item.record.report]
    const owner = item.pattern === undefined ? pattern : book.patterns?.[item.pattern]
    return item.area === undefined ? owner?.content : owner?.areas?.find(a => a.id === item.area)?.content
  }
  function append(record: PageRecord, x: number, y: number, replaced?: string[]): void {
    if (record.design === 'blank' && !book.designs.blank) return
    const design = book.designs[record.design]
    if (!design) throw new Error('Unknown composition design: ' + record.design)
    if (!seen.has(record.design)) {
      for (const style of design.styles) {
        const local = { ...style, name: styleKey(record.design, style.name) }
        if (style.parentStyle) local.parentStyle = styleKey(record.design, style.parentStyle)
        styles.push(local)
      }
      seen.add(record.design)
    }
    const omitted = (replaced?.length || design.textGroups) && design.paint ? new Set<ElementDef>() : undefined
    const local = bind(design.elements, record, design, '', styles, font, replaced, omitted)
    for (let i = 0; i < local.length; i++) {
      const item = local[i]!
      local[i] = { ...item, x: item.x + x, y: item.y + y }
    }
    const key = design.paint ? design.paint.source : record.design
    let target = layers.get(key)
    if (!target) { target = []; layers.set(key, target) }
    if (design.paint) collectLayers(local, design.elements, design.paint.indices, { value: 0 }, target, omitted)
    else {
      for (const element of local) target.push({ element, index: target.length, children: null })
    }
  }
  if (page.furniture) append(page.furniture, 0, 0)
  for (const item of page.items) {
    const record = item.repeatDesign === undefined ? item.record : { ...item.record, design: item.repeatDesign }
    const content = contentOf(item)
    append(record, item.x, item.y, content?.replaced?.[record.heading ? 'heading' : 'detail'])
  }
  const elements: ElementDef[] = []
  for (const group of layers.values()) {
    for (const element of orderedLayers(group)) elements.push(element)
  }
  const parameters: Record<string, unknown> = {}
  if (book.ruleReports || pattern?.content || pattern?.areas || page.items.some(item => item.pattern !== undefined)) {
    const templates = new Map<string, ResolvedSubreportTemplate>()
    for (let i = 0; i < page.items.length; i++) {
      const { area, record, x, y, width, height } = page.items[i]!
      if (record.vacant) continue
      const kind = record.heading ? 'heading' : 'detail'
      const item = page.items[i]!
      const content = contentOf(item)
      const template = content?.[kind]
      if (!template) continue
      const ref = 'composition:' + kind + ':' + encodeURIComponent(JSON.stringify([item.pattern ?? page.pattern, area, width, height, record.report, record.fit])).replace(/'/g, '%27')
      if (!templates.has(ref)) {
        const linked = content?.linked?.[kind]
        const local = linked && { ...reportOptions?.(linked.id), ...linked.options }
        templates.set(ref, {
          template: record.fit ? fitTemplate(template,width,record.fit) : cellTemplate(template, width, height),
          workingDirectory: local?.workingDirectory,
          resources: local?.resources && { ...local.resources, pageImages: book.images },
          resolveSubreportTemplate: local?.resolveSubreportTemplate,
        })
      }
      parameters['cell' + i] = [record.values]
      elements.push({
        type: 'subreport', x, y, width, height, usingCache: true, fixedBox: true,
        templateExpression: "'" + ref + "'", dataSourceExpression: 'param.cell' + i,
      })
    }
    const resolve = options?.resolveSubreportTemplate
    options = {
      ...options,
      resolveSubreportTemplate(ref, context) {
        const template = templates.get(ref)
        if (template) return template
        return resolve ? resolve(ref, context) : null
      },
    }
  }
  return {
    template: {
      page: { width, height, margins: { left: 0, top: 0, right: 0, bottom: 0 } }, styles,
      bands: { title: { height, elements: [{ type: 'frame', x: 0, y: 0, width, height, elements }] } },
    },
    data: { rows: [{}], parameters },
    options: { ...options, resources: compositionResources(book.images, options?.resources) },
  }
}

/** An insertion index counts grid pages before the band report. */
export function composePages(book: PageComposition, font: string, options?: CreateReportOptions,
  insertions: { index: number; report: ReportBookInput }[] = []): RenderDocument {
  const sheets = paginateComposition(book, 1, options?.fontMap)
  const parts: ReportBookInput[] = sheets.map(page => compositionPart(page, book, font, options))
  for (const entry of [...insertions].reverse().sort((a, b) => b.index - a.index)) {
    if (!Number.isInteger(entry.index) || entry.index < 0 || entry.index > sheets.length) throw new RangeError('Invalid insertion index')
    parts.splice(entry.index, 0, entry.report)
  }
  return createReportBook(parts, { continuousPageNumbers: true })
}
