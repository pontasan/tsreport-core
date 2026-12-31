import { layoutGrid, type GridMaster } from './grid.js'
import type { CompositionPage, PagePattern, PageRecord, PageSection } from './composition.js'

export type AreaSource =
  | { type: 'main' }
  | { type: 'independent' }
  | { type: 'continue'; from: string }
  | { type: 'same'; from: string }
  | { type: 'children'; from: string; field: string }

/** Coordinates are in points relative to the sheet, including its margins. */
export interface CompositionArea extends GridMaster {
  id: string
  x: number
  y: number
  source: AreaSource
  content?: PagePattern['content']
}

type Item = CompositionPage['items'][number]
type Plan = { areas: CompositionArea[]; next: Map<string, CompositionArea> }

export function areaPlan(pattern: PagePattern, section: PageSection): Plan {
  const definitions = pattern.areas!
  if (!Number.isFinite(pattern.master.width + pattern.master.height)) throw new RangeError('Invalid page size')
  const seen = new Map<string, CompositionArea>()
  const next = new Map<string, CompositionArea>()
  const areas: CompositionArea[] = []
  let main = 0
  for (const area of definitions) {
    const { id, x, y, width, height, source } = area
    if (typeof id !== 'string' || !id.trim() || id in Object.prototype || seen.has(id)) throw new Error('Duplicate or missing area ID: ' + id)
    if (!Number.isFinite(x + y + width + height) || x < 0 || y < 0 ||
        x + width > pattern.master.width + 1e-8 || y + height > pattern.master.height + 1e-8) {
      throw new RangeError('Area outside page: ' + id)
    }
    for (const other of seen.values()) {
      if (Math.min(x + width, other.x + other.width) - Math.max(x, other.x) > 1e-8 &&
          Math.min(y + height, other.y + other.height) - Math.max(y, other.y) > 1e-8) {
        throw new RangeError('Overlapping areas: ' + other.id + ', ' + id)
      }
    }
    // Validate the grid even if no records reach it on this page.
    layoutGrid([0], { master: area })
    switch (source.type) {
      case 'main': main++; break
      case 'independent': break
      case 'continue':
        if (next.has(source.from)) throw new Error('Multiple continuations from area: ' + source.from)
        next.set(source.from, area)
        break
      case 'same': break
      case 'children':
        if (!source.field) throw new Error('Missing child field: ' + id)
        break
      default: throw new Error('Invalid area source: ' + id)
    }
    seen.set(id, area)
  }
  if (main !== 1) throw new Error('Exactly one area must start the main data')
  for (const id of Object.keys(section.areaRecords ?? {})) {
    if (seen.get(id)?.source.type !== 'independent') throw new Error('Unassigned independent data: ' + id)
  }
  const ready = new Set<string>()
  const path = new Set<string>()
  function visit(area: CompositionArea) {
    if (ready.has(area.id)) return
    if (path.has(area.id)) throw new Error('Circular area reference: ' + area.id)
    path.add(area.id)
    if ('from' in area.source) {
      const prior = seen.get(area.source.from)
      if (!prior) throw new Error('Unknown source area: ' + area.source.from)
      visit(prior)
    }
    path.delete(area.id)
    ready.add(area.id)
    areas.push(area)
  }
  for (const area of definitions) visit(area)
  return { areas, next }
}

function areaChain(start: CompositionArea, next: Map<string, CompositionArea>): CompositionArea[] {
  const chain = [start]
  let area = next.get(start.id)
  while (area) {
    chain.push(area)
    area = next.get(area.id)
  }
  return chain
}

export function areaSlots(area: CompositionArea) {
  return layoutGrid(Array.from({ length: area.columns * area.rows }), { master: area })[0]!.items
}

export function areaTop(pattern: PagePattern, area: CompositionArea, master: GridMaster) {
  return area.y + ((master.margins?.top ?? 0) - (pattern.master.margins?.top ?? 0))
}

export function paginateAreas(pattern: PagePattern, section: PageSection, first: number,
  openingBottom: number | undefined, place: (records: PageRecord[], chain: CompositionArea[], capacity?: number) => { items: Item[] }[]): CompositionPage[] {
  const { areas, next } = areaPlan(pattern, section)
  // A forced side break must be resolved before independent lists advance.
  if (section.rules?.flow) areas.unshift(...areas.splice(areas.findIndex(a => a.source.type === 'main'), 1))
  const pages: CompositionPage[] = []
  const openingMaster = (first % 2 ? pattern.right : pattern.left) ?? pattern.master
  const capacity = new Map<string, number>()
  if (openingBottom !== undefined) {
    // Reserve space in all dependent views before accepting a parent in
    // the remaining height. Children may expand to several slots per row.
    const owners = new Map<string, string>()
    const dependents = new Map<string, CompositionArea[]>()
    for (const area of areas) {
      const { id, source } = area
      owners.set(id, source.type === 'continue' ? owners.get(source.from)! : id)
      if (source.type !== 'same' && source.type !== 'children') continue
      const parent = owners.get(source.from)!
      const list = dependents.get(parent)
      if (list) list.push(area)
      else dependents.set(parent, [area])
      let room = 0
      for (const frame of areaChain(area, next)) {
        const top = areaTop(pattern, frame, openingMaster)
        const slots = areaSlots(frame)
        let available = 0
        for (const cell of slots) if (top + cell.y + cell.height <= openingBottom + 1e-8) available++
        if (!available) break
        room += available
      }
      capacity.set(id, room)
    }
    const used = new Map<string, number>()
    function reserve(parent: string, values: PageRecord['values'], heading?: boolean): boolean {
      const views = dependents.get(parent)
      if (!views) return true
      for (const { id, source } of views) {
        if (source.type === 'children' && heading) continue
        const rows = source.type === 'children' ? values[source.field] : [values]
        if (!Array.isArray(rows)) throw new TypeError('Expected child rows for area: ' + id)
        const count = (used.get(id) ?? 0) + rows.length
        if (count > capacity.get(id)!) return false
        used.set(id, count)
        for (const row of rows) if (!reserve(id, row, heading)) return false
      }
      return true
    }
    for (const { id, source } of areas) {
      if (!dependents.has(id) || (source.type !== 'main' && source.type !== 'independent')) continue
      const rows = source.type === 'main' ? section.records : section.areaRecords?.[id] ?? []
      let count = 0
      for (const row of rows) {
        if (!row.generated && !reserve(id, row.values, row.heading)) break
        count++
      }
      capacity.set(id, count)
    }
  }
  const byArea = new Map<string, Map<number, Item[]>>()
  function add(index: number, area: CompositionArea, item: Item, group: Map<number, Item[]>) {
    while (pages.length <= index) {
      const number = first + pages.length
      const master = (number % 2 ? pattern.right : pattern.left) ?? pattern.master
      pages.push({ master, number, items: [], pattern: section.pattern })
    }
    const master = pages[index]!.master
    const x = area.x + ((master.margins?.left ?? 0) - (pattern.master.margins?.left ?? 0))
    const y = areaTop(pattern, area, master)
    if (x < 0 || y < 0 || x + area.width > master.width + 1e-8 || y + area.height > master.height + 1e-8) {
      throw new RangeError('Area outside facing page: ' + area.id)
    }
    const placed = { ...item, area: area.id, x: x + item.x, y: y + item.y }
    pages[index]!.items.push(placed)
    let row = group.get(index)
    if (!row) { row = []; group.set(index, row) }
    row.push(placed)
  }
  for (const area of areas) {
    const source = area.source
    if (source.type === 'continue') continue
    const chain = areaChain(area, next)
    const group = new Map<number, Item[]>()
    for (const frame of chain) byArea.set(frame.id, group)
    if (source.type === 'main' || source.type === 'independent') {
      const records = source.type === 'main' ? section.records : section.areaRecords?.[area.id] ?? []
      const grids = place(records, chain, capacity.get(area.id))
      for (let i = 0; i < grids.length; i++) {
        const frame = chain[i % chain.length]!
        for (const item of grids[i]!.items) add(Math.floor(i / chain.length), frame, item, group)
      }
      continue
    }
    const parents = byArea.get(source.from)
    if (!parents?.size) continue
    const slots = chain.flatMap(frame => areaSlots(frame).map(slot => ({ frame, slot })))
    const initial = openingBottom === undefined ? slots : slots.filter(({ frame, slot }) =>
      areaTop(pattern, frame, openingMaster) + slot.y + slot.height <= openingBottom + 1e-8).slice(0, capacity.get(area.id))
    let page = -1
    let position = 0
    for (const [parentPage, items] of parents) {
      if (page < parentPage) { page = parentPage; position = 0 }
      if (source.type === 'same' && items.filter(i => !i.record.generated).length > (page === 0 ? initial : slots).length) {
        throw new RangeError('Matching records do not fit area: ' + area.id)
      }
      for (const item of items) {
        if (item.record.generated || (source.type === 'children' && item.record.heading)) continue
        const rows = source.type === 'same' ? [item.record.values] : item.record.values[source.field]
        if (!Array.isArray(rows)) throw new TypeError('Expected child rows for area: ' + area.id)
        for (const values of rows) {
          if (!values || typeof values !== 'object' || Array.isArray(values)) throw new TypeError('Expected a child record')
          if (position === (page === 0 ? initial : slots).length) { page++; position = 0 }
          const { frame, slot } = (page === 0 ? initial : slots)[position++]!
          const record: PageRecord = { design: 'blank', values }
          if (source.type === 'same' && item.record.heading) record.heading = true
          add(page, frame, { ...slot, record }, group)
        }
      }
    }
  }
  return pages
}
