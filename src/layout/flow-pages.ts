import { prepareReportFit } from './report-fit.js'
import type { FontMap } from './engine.js'
import { areaTop, paginateAreas } from './composition-areas.js'
import type { CompositionPage, PagePattern, PageRecord, PageSection } from './composition.js'
import { layoutGrid, takeGrid, type FlowSpace, type GridMaster, type GridItem } from './grid.js'
import { LayoutConflictError, compileDecisions, totals, type LayoutFlow } from './layout-flow.js'

type Stream = { records: PageRecord[]; next: number; repeat?: number }
const isDetail = (r: PageRecord) => !r.generated && !r.heading && !r.vacant

/** Plan each physical sheet once, keeping independent lists on independent cursors. */
export function paginateFlow(section: PageSection, patterns: Record<string, PagePattern>, start: number,
  bottom: number | undefined, position: (pattern: PagePattern, offset: PageSection['offset']) => PagePattern, fonts?: FontMap) {
  const flow = section.rules!.flow!
  const fitters = new Map<string,ReturnType<typeof prepareReportFit>>()
  for (const policy of flow.fitReports??[]) {
    if (!fonts || !section.fitSources) throw new Error('Missing report measurement resources')
    fitters.set(policy.report,prepareReportFit(section.fitSources[policy.report]!,policy,fonts))
  }
  const choices = compileDecisions(flow.pages ?? [], true)
  const details = compileDecisions(flow.details ?? [], false)
  const main: Stream = { records: section.records, next: 0 }
  const others = new Map<string, Stream>()
  for (const [id, records] of Object.entries(section.areaRecords ?? {})) others.set(id, { records, next: 0 })
  const streams = [main, ...others.values()]
  const rows = main.records.filter(isDetail)
  const before = new Uint32Array(main.records.length + 1)
  for (let i = 0; i < main.records.length; i++) before[i + 1] = before[i]! + Number(isDetail(main.records[i]!))
  const pages: CompositionPage[] = []
  const partial = bottom !== undefined
  const byId = new Map<string, PagePattern>()
  const sizing = !!flow.fitReports?.length || !!flow.fitText || main.records.some(row => row.placement?.height !== undefined) || details.some(d => d.rule.placement?.height !== undefined)
  let skipped = false
  const carried: Record<string, number> = Object.create(null)
  while (streams.some(stream => stream.next < stream.records.length)) {
    let number = start + pages.length
    let opening = pages.length === 0 ? bottom : undefined
    const pagePosition = before[main.next]!
    const common = { param: flow.parameters, page: number, side: number % 2 ? 'right' : 'left' }
    function scope(i: number) {
      return { ...common, position: i + 1, remaining: rows.length - i, field: rows[i]?.values,
        previous: rows[i - 1]?.values, next: rows[i + 1]?.values }
    }
    let chosen
    if (pagePosition < rows.length) {
      const ctx = scope(pagePosition)
      for (const choice of choices) if (choice.matches(ctx)) {
        if (chosen) throw new LayoutConflictError('page',[chosen.index,choice.index],'page '+number)
        chosen = choice
        if (flow.match === 'first') break
      }
    }
    const id = chosen?.rule.pattern ?? section.pattern
    let pattern = byId.get(id)
    if (!pattern) {
      if (!Object.prototype.hasOwnProperty.call(patterns, id)) throw new Error('Unknown page pattern: ' + id)
      pattern = position(patterns[id]!, section.offset)
      byId.set(id, pattern)
    }
    let master = (number % 2 ? pattern.right : pattern.left) ?? pattern.master
    if (opening !== undefined && (master.width !== patterns[section.pattern]!.master.width || master.height !== patterns[section.pattern]!.master.height))
      throw new Error('Cannot share sheets of different sizes')
    let progress = 0
    let sideBreak = false
    const selected: PageRecord[] = []
    const prior = main.next
    function take(stream: Stream, grid: GridMaster, area: string | undefined, first: boolean, limit?: number, capacity?: number) {
      const primary = stream === main
      function decide(row: PageRecord, index: number, space: FlowSpace) {
        const placement = { ...row.placement }
        if (!primary) return { record: row, placement }
        if (row.heading) {
          placement.repeatHeader = pattern!.repeat
          if (pattern!.keep) placement.keepWithNext = 'page'
        }
        if (!isDetail(row) || (!details.length && !row.fitCells)) return { record: row, placement }
        const ctx = { ...scope(before[index]!), ...space, area, columns: grid.columns, rows: grid.rows }
        const used = new Map<string,number>()
        const decisions: number[] = []
        let report: string | undefined
        for (const { rule, index: ruleIndex, matches } of details) {
          if ((rule.area !== undefined && rule.area !== area) || !matches(ctx)) continue
          const properties = Object.keys(rule.placement ?? {})
          if (rule.report) properties.push('report')
          for (const key of properties) {
            if (used.has(key)) {
              if (flow.match !== 'first') throw new LayoutConflictError('detail',[used.get(key)!,ruleIndex],key+' at record '+ctx.position+', page '+number)
              continue
            }
            used.set(key, ruleIndex)
            if (key === 'report') report = rule.report
            else Object.assign(placement, { [key]: rule.placement![key as keyof GridItem] })
            if (decisions[decisions.length - 1] !== ruleIndex) decisions.push(ruleIndex)
          }
        }
        if ((typeof placement.columnSpan === 'number' && placement.columnSpan > grid.columns) ||
            (typeof placement.rowSpan === 'number' && placement.rowSpan > grid.rows))
          throw new Error('Span exceeds ' + id + ' ' + (area ?? '') + ' at record ' + ctx.position)
        const bound = report ?? section.fitBindings?.[JSON.stringify([id,area])]
        if (bound && fitters.has(bound)) {
          if (placement.height!==undefined) throw new Error('Conflicting report and fixed height at record '+ctx.position)
          return {record:{...row,decisions,report:bound},placement}
        }
        if (row.measuredByWidth && placement.height !== undefined) throw new Error('Conflicting measured and fixed height at record ' + ctx.position)
        return { record: decisions.length ? { ...row, decisions, report } : row, placement }
      }
      const result = takeGrid(stream.records, stream.next, { master: grid, startPageNumber: number,
        rowSizing: primary && sizing ? 'content' : 'fixed' }, first, first && opening === undefined, limit, capacity, stream.repeat, decide, primary && (flow.fitText || flow.fitReports?.length) ?
          row=>{
            if (!row.report || !row.fitCells) return row.measuredByWidth
            const fit=fitters.get(row.report)
            if (!fit) return
            const cells=row.fitCells[row.report]??=Object.create(null)
            return width=>cells[width]??=fit(row.values,width)
          } : undefined)
      for (const item of result.page.items) {
        const row=item.record
        const fit=row.report && row.fitCells?.[row.report]?.[item.width]
        if (fit && typeof fit!=='string') item.record={...row,fit}
        if (item.repeated && row.generated && row.values.group) {
          item.record = { ...item.record, values: { ...row.values, group: { ...row.values.group as object, continued: true } } }
        }
      }
      if (result.sideBreak) sideBreak = true
      progress += result.next - stream.next
      if (primary) for (const item of result.page.items) if (!item.repeated && isDetail(item.record)) selected.push(item.record)
      stream.next = result.next
      stream.repeat = result.repeat
      return result
    }
    let sheets: CompositionPage[]
    if (pattern.areas) {
      const collect = (occupied?: CompositionPage) => paginateAreas(pattern!, { ...section, pattern: id }, number, opening, (_, chain, capacity) => {
        const root = chain[0]!
        const stream = root.source.type === 'main' ? main : others.get(root.id)
        if (!stream || sideBreak || (occupied && (stream === main || occupied.items.some(item => chain.some(a => a.id === item.area))))) return []
        const out = []
        let room = capacity
        for (const frame of chain) {
          const limit = opening === undefined ? undefined : opening - areaTop(pattern!, frame, master)
          const result = take(stream, frame, frame.id, frame === root, limit, room)
          out.push(result.page)
          if (room !== undefined) room -= result.page.items.length
          if (result.blocked || result.sideBreak || stream.next >= stream.records.length) break
        }
        return out
      })
      sheets = collect()
      // Child overflow occupies physical pages. Populate independent lists on
      // those sheets too, without consuming any additional parent records.
      for (let i = 1; i < sheets.length && !sideBreak; i++) {
        number = sheets[i]!.number
        master = sheets[i]!.master
        opening = undefined
        for (const [j, extra] of collect(sheets[i]).entries()) {
          if (sheets[i+j]) sheets[i+j]!.items.push(...extra.items)
          else sheets.push(extra)
        }
      }
    } else {
      if (others.size) throw new Error('Missing independent areas in ' + id)
      sheets = [take(main, master, undefined, true, opening).page]
    }
    if (!progress) {
      if (opening === undefined && (!sideBreak || skipped))
        throw new Error('Cannot place record ' + (pagePosition + 1) + ' on page ' + number + ' (' + id + ')')
      skipped = opening === undefined
      pages.push({ number, master, pattern: id, items: [] })
      continue
    }
    skipped = false
    if ((flow.balance || flow.fill) && prior < main.next && main.next === main.records.length) {
      if (opening !== undefined) throw new Error('Finishing a grid requires a full sheet')
      finishGrid(sheets[0]!, pattern, flow)
    }
    for (const [offset, sheet] of sheets.entries()) {
      if (offset > 0) selected.length = 0
      sheet.pattern = id
      sheet.decision = chosen?.index
      if (flow.pageFields || flow.sum) {
        const first: Record<string, unknown> = Object.create(null)
        const last: Record<string, unknown> = Object.create(null)
        for (const key of flow.pageFields ?? []) {
          first[key] = selected[0]?.values[key]
          last[key] = selected[selected.length - 1]?.values[key]
        }
        const pageTotals = totals(selected, flow.sum)
        const folio = { number: sheet.number, first, last, ...pageTotals, carry: { ...carried },
          isFirst: pages.length === 0, isLast: offset === sheets.length - 1 && streams.every(s=>s.next===s.records.length) }
        for (const [key, value] of Object.entries(pageTotals.sum)) carried[key] = (carried[key] ?? 0) + value
        for (const item of sheet.items) {
          const r = item.record
          if ('folio' in r.values) throw new Error('Conflicting page field: folio')
          item.record = { ...r, sourceValues: r.sourceValues ?? r.values, values: { ...r.values, folio } }
        }
      }
      pages.push(sheet)
    }
  }
  const locked = new Set(main.records.flatMap(row=>row.locks?.filter(l=>l.section===section.sectionId)??[]))
  if (locked.size) {
    for (const [index,sheet] of pages.entries()) for (const item of sheet.items) {
      const lock=item.record.locks?.find(l=>l.section===section.sectionId)
      if (!lock || item.repeated || !locked.has(lock)) continue
      if (lock.page!==index || lock.pattern!==sheet.pattern || lock.row!==item.row || lock.column!==item.column || lock.area!==item.area)
        throw new Error('Fixed placement conflict on page '+sheet.number+', row '+(item.row+1)+', column '+(item.column+1))
      locked.delete(lock)
    }
    if (locked.size) throw new Error('Missing fixed placement')
  }
  const multiple = flow.multiple ?? 1
  if (!Number.isSafeInteger(multiple) || multiple < 1 || multiple > 256) throw new Error('Invalid page multiple')
  if (multiple > 1 && partial) throw new Error('Page multiples require a new sheet')
  while (pages.length % multiple) {
    const number = start + pages.length
    const base = patterns[section.pattern]!
    pages.push({ number, pattern: section.pattern, master: (number % 2 ? base.right : base.left) ?? base.master, items: [] })
  }
  return pages
}

// Work only with unoccupied cells on the final sheet of the primary list.
function finishGrid(sheet: CompositionPage, pattern: PagePattern, flow: LayoutFlow) {
  const primary = pattern.areas?.find(a => a.source.type === 'main')
  const chain = new Set<string>()
  let area = primary
  while (area) {
    chain.add(area.id)
    area = pattern.areas!.find(a => a.source.type === 'continue' && a.source.from === area!.id)
  }
  for (const grid of pattern.areas?.filter(a => chain.has(a.id)) ?? [undefined]) {
    const master = grid ?? sheet.master
    const left = grid ? grid.x + (sheet.master.margins?.left ?? 0) - (pattern.master.margins?.left ?? 0) : 0
    const top = grid ? areaTop(pattern, grid, sheet.master) : 0
    const cells = layoutGrid(Array.from({length: master.rows * master.columns}), {master})[0]?.items ?? []
    const items = sheet.items.filter(item => item.area === grid?.id)
    if (flow.balance && master.order === 'column' && items.length) {
      if (master.reserved?.length || master.rowWeights || master.columnWeights || items.some((item, i) =>
        item.width !== cells[i]?.width || item.height !== cells[i]?.height || item.record.placement?.keepWithNext ||
        item.record.placement?.breakBefore || item.record.generated || item.record.heading || item.record.vacant))
        throw new Error('Balancing requires uniform, unreserved detail cells')
      const size = Math.floor(items.length / master.columns)
      let index = 0
      for (let column = 0; column < master.columns; column++) {
        const length = size + Number(column < items.length % master.columns)
        for (let row = 0; row < length; row++) {
          const cell = cells[column * master.rows + row]!
          const item = items[index++]!
          item.x = left + cell.x
          item.y = top + cell.y
          item.column = cell.column
          item.row = cell.row
        }
      }
    }
    if (flow.fill) for (const cell of cells) {
      const x = left + cell.x
      const y = top + cell.y
      if (sheet.items.some(other => other.x < x + cell.width - 1e-8 && x < other.x + other.width - 1e-8 &&
        other.y < y + cell.height - 1e-8 && y < other.y + other.height - 1e-8)) continue
      sheet.items.push({area: grid?.id, x, y, width: cell.width, height: cell.height, row: cell.row, column: cell.column, columnSpan: cell.columnSpan,
        record: {design: 'blank', report: flow.fill, generated: true, values: {}}})
    }
  }
}
