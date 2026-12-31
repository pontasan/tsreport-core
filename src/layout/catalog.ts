import { measurementFonts, prepareReportFit } from './report-fit.js'
import { layoutInput, flowRecords, type LayoutFlow } from './layout-flow.js'
import { layoutText } from './text-layout.js'
import type { FontMap } from './engine.js'
import type { PagePattern, PageRecord, PageSection, CompositionPage } from './composition.js'
import { collectGridWidths, type GridItem } from './grid.js'
import { buildSubjectIndex, type IndexMarker } from './subject-index.js'

type Condition = { field: string; equals: string | number | boolean }
export interface CatalogRules {
  flow?: LayoutFlow
  filter?: Condition
  sort?: { field: string; descending?: boolean }
  group?: { field: string; height?: number }
  variants?: { when: Condition; pattern: string; placement?: GridItem }[]
  height?: { field: string; text?: { fontId: string; fontSize: number; width: number; lineHeight?: number }; padding?: number; minimum?: number }
  startSide?: 'recto' | 'verso' | 'left' | 'right'
  required?: string[]
  images?: string[]
  index?: string
  reference?: { field: string; target: string; output: string }
}

function compare(a: unknown, b: unknown) {
  if (a === b) return 0
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'ja', { numeric: true })
}
function match(row: PageRecord, test: Condition) {
  return row.values[test.field] === test.equals
}

export function measureCatalog(section: PageSection, fonts: FontMap | undefined, patterns: Record<string, PagePattern>,
  position: (pattern: PagePattern, offset: PageSection['offset']) => PagePattern) {
  function candidateWidths(flow:LayoutFlow) {
    const widths = new Map<string,Set<number>>()
    const spans = new Set<number | 'all'>([1])
    let variable = false
    function span(item?: GridItem) {
      if (item?.columnSpan !== undefined) spans.add(item.columnSpan)
      if (item?.minWidth) variable = true
    }
    for (const row of section.records) span(row.placement)
    for (const detail of flow.details ?? []) if (!detail.disabled) span(detail.placement)
    for (const id of new Set([section.pattern,...(flow.pages ?? []).filter(r=>!r.disabled).map(r=>r.pattern)])) {
      const p = position(patterns[id]!,section.offset)
      const grids = p.areas ?? [p.master,p.left,p.right]
      for (const grid of grids) if (grid) {
        if (variable && Number.isSafeInteger(grid.columns)) for (let i=1; i<=grid.columns; i++) spans.add(i)
        const key=JSON.stringify([id,'id' in grid ? grid.id : null])
        let sizes=widths.get(key)
        if (!sizes) widths.set(key,sizes=new Set())
        collectGridWidths(grid, spans, sizes)
      }
    }
    return widths
  }
  const flow = section.rules?.flow
  if (flow?.fitReports?.length) {
    if (!fonts || !section.fitSources) throw new Error('Missing report measurement resources')
    if (flow.fitText || section.rules?.height) throw new Error('Conflicting report height rules')
    for (const policy of flow.fitReports) prepareReportFit(section.fitSources[policy.report]!,policy,fonts)
    section[measurementFonts]=fonts
    section.cells=section.records.map(()=>Object.create(null))
  }
  if (flow?.fitText) {
    if (section.rules?.height) throw new Error('Conflicting text height rules')
    const {field, fontId, fontSize, inset = 0, padding = 0, minimum = 0} = flow.fitText
    const font = fonts?.get(fontId)
    if (!font || !field || !(fontSize > 0 && Math.min(inset,padding,minimum) >= 0 && Number.isFinite(inset+padding+minimum+fontSize)))
      throw new Error('Invalid fit settings or missing font: ' + fontId)
    const widths = new Set<number>()
    for (const sizes of candidateWidths(flow).values()) for (const width of sizes) widths.add(width)
    const prepare = layoutInput(flow)
    section.fitted = section.records.map(row => {
      const heights:Record<string,number> = Object.create(null)
      if (row.heading || row.vacant || section.rules?.filter && !match(row, section.rules.filter)) return heights
      const input = prepare(row)
      if (!input) return heights
      const text = input.values[field]
      if (typeof text !== 'string') throw new Error('Expected a text field: ' + field)
      for (const width of widths) {
        if (width <= inset) continue
        const height = text === '' ? font.getLineHeight(fontSize) :
          layoutText(text,font,fontSize,{maxWidth:width-inset,stretchWithOverflow:true}).totalHeight
        heights[width] = Math.max(minimum, height+padding)
      }
      return heights
    })
  }
  const rule = section.rules?.height
  if (!rule?.text) return
  const { fontId, fontSize, width, lineHeight } = rule.text
  const font = fonts?.get(fontId)
  if (!font || !(width > 0 && fontSize > 0)) throw new Error('Expected a loaded font, field width and font size: ' + fontId)
  const prepare = section.rules?.flow && layoutInput(section.rules.flow)
  section.measured = section.records.map(row => {
    if (row.heading || row.vacant || section.rules?.filter && !match(row, section.rules.filter)) return 0
    const prepared = prepare ? prepare(row) : row
    if (!prepared) return 0
    const text = prepared.values[rule.field]
    if (text === '' || (text === undefined && section.rules?.reference?.output === rule.field))
      return Math.max(rule.minimum ?? 0, (lineHeight ?? font.getLineHeight(fontSize)) + (rule.padding ?? 0))
    if (typeof text !== 'string') throw new Error('Invalid text height field: ' + rule.field)
    const result = layoutText(text, font, fontSize, { maxWidth: width, stretchWithOverflow: true })
    const height = lineHeight === undefined ? result.totalHeight : result.lines.length * lineHeight
    return Math.max(rule.minimum ?? 0, height + (rule.padding ?? 0))
  })
}

export function catalogSection(section: PageSection, patterns: Record<string, PagePattern>): PageSection {
  const rules = section.rules
  if (!rules) return section
  const { group, variants, filter, sort, height, startSide } = rules
  const flow = rules.flow
  const prepare = flow && layoutInput(flow)
  if (flow && ((group && flow.groups?.length) || (sort && flow.sort?.length) || (variants && flow.details?.length))) throw new Error('Conflicting layout rules')
  if (!(flow || group || variants || filter || sort || height || startSide)) return section
  let records: PageRecord[] = []
  let rows: PageRecord[] = []
  function flush() {
    if (sort || group) rows.sort((a, b) => {
      const byGroup = group && compare(a.values[group.field], b.values[group.field])
      if (byGroup) return byGroup
      return sort ? compare(a.values[sort.field], b.values[sort.field]) * (sort.descending ? -1 : 1) : 0
    })
    let previous: unknown
    for (const [i, row] of rows.entries()) {
      const placement = { ...row.placement }
      let variant: string | undefined
      if (variants) {
        const hits = variants.filter(v => match(row, v.when))
        if (hits.length !== 1) throw new Error('Expected one matching layout variant at ' + section.sectionId + ', row ' + (i + 1))
        variant = hits[0]!.pattern
        if (!Object.prototype.hasOwnProperty.call(patterns, variant) || patterns[variant]!.areas || patterns[section.pattern]!.areas)
          throw new Error('Expected a single-area layout variant: ' + variant)
        Object.assign(placement, hits[0]!.placement)
      }
      if (height) {
        const value = row.values[height.field]
        if (height.text) {
          placement.height = row.placement!.height
        } else {
          if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (value === 0 && !height.minimum)) throw new Error('Invalid height field: ' + height.field)
          placement.height = Math.max(height.minimum ?? 0, value)
        }
      }
      if (group) {
        const key = row.values[group.field]
        if (key == null || key === '') throw new Error('Missing group field: ' + group.field)
        if (!i || key !== previous) records.push({ heading: true, design: 'blank', values: { [group.field]: key },
          placement: { columnSpan: 'all', height: group.height } })
        previous = key
      }
      records.push({ ...row, variant, placement })
    }
    rows = []
  }
  for (const [n, row] of section.records.entries()) {
    if (row.heading || row.vacant) {
      flush()
      if (row.heading && group) throw new Error('Cannot mix generated and explicit headings')
      records.push(row)
    } else if (!filter || match(row, filter)) {
      const prepared = prepare ? prepare(row) : row
      if (!prepared) {
        if (row.locks?.some(l=>l.section===section.sectionId)) throw new Error('Filter excludes a fixed record: '+(n+1))
        continue
      }
      if (height?.text && section.measured?.[n] === undefined) throw new Error('Missing text measurement')
      if (flow?.fitReports?.length) {
        if (!section.cells?.[n]) throw new Error('Missing measured reports')
        rows.push({...prepared,fitCells:section.cells[n]})
      } else if (flow?.fitText) {
        if (!section.fitted?.[n]) throw new Error('Missing cell measurements')
        rows.push({...prepared, measuredByWidth:section.fitted[n]})
      } else rows.push(height?.text ? { ...prepared, placement: { ...prepared.placement, height: section.measured![n] } } : prepared)
    } else if (row.locks?.some(l=>l.section===section.sectionId)) throw new Error('Filter excludes a fixed record: '+(n+1))
  }
  flush()
  if (filter || flow?.filter) for (let i = records.length - 1; i >= 0; i--)
    if (records[i]!.heading && (!records[i + 1] || records[i + 1]!.heading)) records.splice(i, 1)
  if (flow) records = flowRecords(records, flow)
  if (startSide && records.length) {
    if (section.start === 'after') throw new Error('A side-specific section requires a new page')
    records[0] = { ...records[0]!, placement: { ...records[0]!.placement, breakBefore: startSide } }
  }
  return { ...section, records }
}

export function catalogIndex(pages: CompositionPage[], sections: PageSection[], field: string) {
  const markers: IndexMarker[] = []
  for (const sheet of pages) for (const item of sheet.items) {
    if (item.record.generated || item.record.heading || item.record.vacant || sections[item.sectionIndex ?? sheet.sectionIndex!]!.rules?.index) continue
    const value = item.record.values[field]
    if (value !== undefined && value !== null && value !== '')
      markers.push({ path: [String(value)], reference: sheet.number })
  }
  return buildSubjectIndex(markers).map(entry => ({ label: entry.label,
    pages: entry.pages.map(p => p.start === p.end ? String(p.start) : p.start + '–' + p.end).join(', ') }))
}

export function catalogLocations(pages: CompositionPage[], sections: PageSection[]) {
  const indexes = new Map<string, ReturnType<typeof catalogIndex>>()
  const lookups = new Map<string, Map<string, string>>()
  function index(field: string) {
    if (!indexes.has(field)) indexes.set(field, catalogIndex(pages, sections, field))
    return indexes.get(field)!
  }
  return sections.map(section => {
    const { index: field, reference } = section.rules ?? {}
    if (field) return { ...section, records: index(field).map(values => ({ design: 'blank', values })) }
    if (!reference) return section
    if (!lookups.has(reference.target)) lookups.set(reference.target, new Map(index(reference.target).map(r => [r.label, r.pages])))
    const lookup = lookups.get(reference.target)!
    const prepare = section.rules?.flow && layoutInput(section.rules.flow)
    const records = section.records.map(row => {
      if (row.heading || row.vacant || section.rules?.filter && !match(row, section.rules.filter)) return row
      const key = (prepare ? prepare(row) : row)?.values[reference.field]
      if (key === undefined || key === '') return row
      const value = lookup.get(String(key))
      if (!value) throw new Error('Unresolved page reference: ' + key)
      return { ...row, sourceValues: row.values, values: { ...row.values, [reference.output]: value } }
    })
    return { ...section, records }
  })
}
