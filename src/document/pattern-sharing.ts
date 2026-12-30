import { paginateComposition, positionPattern, type CompositionPage, type PagePattern, type PageSection } from '../layout/composition.js'
import { designBounds } from '../layout/composition-source.js'
import type { GridMaster } from '../layout/grid.js'
import { materializeComposition, type CompositionProject } from './composition.js'
import { layoutComposition, type PageLayoutProject } from './page-layout.js'

export type PatternExclusion = 'structure' | 'fields' | 'geometry' | 'pagination' | 'artwork' | 'custom'
export interface PatternMatch {
  source: string
  target: string
  pages: number[]
  targetPages: number[]
  /** Largest displacement of a printed edge in points. */
  difference: number
  /** Maximum spread of the original frame dimensions, in percent. */
  sizeDifference?: number
}
export interface PatternSharingPlan<A> {
  count: number
  pageCount: number
  matches: PatternMatch[]
  exclusions: { id: string; pages: number[]; reason: PatternExclusion }[]
  apply(selected?: ReadonlySet<string>): PageLayoutProject<A>
}

type Group = { id: string; pattern: PagePattern; sections: number[]; pages: number[] }
type Box = { x: number; y: number; width: number; height: number }
const epsilon = 1e-8

export function canSharePatterns(project: PageLayoutProject): boolean {
  const { layout } = project
  return !layout.snapshot && !project.legacyInsertion && layout.sections.every(s =>
    s.kind === 'pattern' && s.start !== 'after' && !s.rules) &&
    !Object.values(layout.reports).some(r => 'path' in r)
}

function grids(p: PagePattern) {
  return [p.master, p.left ?? p.master, p.right ?? p.master]
}

function structure(m: GridMaster) {
  return [m.width, m.height, m.columns, m.rows, m.order ?? 'row', m.direction ?? 'ltr',
    (m.reserved ?? []).map(r => [r.row, r.column, r.rowSpan ?? 1, r.columnSpan ?? 1]).sort(), m.rowGap ?? 0, m.columnGap ?? 0]
}

type Schema = { flexible: boolean; keys: Map<string, Set<string>>; aliases: Map<string, string | null> }

// Only the comparison of optional roles uses the inferred spelling. The
// document and its expressions always retain the original field names.
function optionalRole(key: string) {
  const name = key.slice('detail:'.length)
  const role = /^(?:(?:item|product)_?)?(model|price|code|image|title|description|spec(?:ification)?s?)$/i.exec(name)
  if (!role) return
  const field = role[1]!.toLowerCase()
  return field.startsWith('spec') ? 'specification' : field
}

function schema(section: PageSection, single: boolean) {
  const keys = new Map<string, Set<string>>()
  let imported = true
  let details = 0
  for (const row of section.records) {
    if (row.variant || row.placement?.height !== undefined || row.placement?.minWidth !== undefined) return
    if (row.design === 'blank') imported = false
    if (!row.heading) details++
    for (const key of Object.keys(row.values)) {
      // Multiple runs of one imported field receive sequential suffixes.
      const base = single ? key : key.replace(/_\d+$/, '')
      const field = Object.prototype.hasOwnProperty.call(row.values, base) ? base : key
      const role = (row.heading ? 'heading:' : 'detail:') + field
      const types = keys.get(role) ?? new Set<string>()
      types.add(typeof row.values[key])
      keys.set(role, types)
    }
  }
  if (!keys.size) return
  let named = false
  const aliases = new Map<string, string | null>()
  if (imported && !single) for (const key of keys.keys()) {
    if (!key.startsWith('detail:') || /^detail:(?:text|image)(?:_\d+)?$/.test(key)) continue
    named = true
    const alias = optionalRole(key)
    if (alias) aliases.set(alias, aliases.has(alias) ? null : key)
  }
  return { keys, aliases, flexible: named && details >= 2 }
}

// A shared layout may have different optional columns on both sides.
// Repeated runs, headings and unassigned artwork cannot supply extra evidence.
function compatible(left: Schema, right: Schema, single: boolean) {
  const a = left.keys
  const b = right.keys
  let common = 0
  let detail = 0
  for (const [key, types] of a) {
    const other = b.get(key)
    if (!other) continue
    if (other.size !== types.size) return false
    for (const type of types) if (!other.has(type)) return false
    common++
    if (key.startsWith('detail:') && !/^detail:(?:text|image)(?:_\d+)?$/.test(key)) detail++
  }
  if (common === a.size && common === b.size) return true
  if (single || detail < 2) return false
  const required = Math.max(a.size, b.size) * 2
  if (common * 3 >= required) return true
  for (const [alias, key] of left.aliases) {
    const other = right.aliases.get(alias)
    if (!key || !other || key === other) continue
    const types = a.get(key)!
    const matching = b.get(other)!
    if (types.size !== matching.size) return false
    for (const type of types) if (!matching.has(type)) return false
    common++
  }
  return common * 3 >= required
}

// Each section retains its own printable rectangle. Only the layout rules
// and the report inside a cell are shared. Compare both sides independently.
type Extent = { minWidth: number; maxWidth: number; minHeight: number; maxHeight: number }
type Cluster = { group: Group; members: Schema[]; extents: Extent[] }

function extents(group: Group, sections: PageSection[]) {
  const result: Extent[] = []
  for (const index of group.sections) {
    for (const [side, grid] of grids(positionPattern(group.pattern, sections[index]!.offset)).entries()) {
      const { width, height } = printable(grid)
      const prior = result[side]
      const box = { minWidth: width, maxWidth: width, minHeight: height, maxHeight: height }
      result[side] = prior ? union(prior, box) : box
    }
  }
  return result
}

function union(a: Extent, b: Extent): Extent {
  return { minWidth: Math.min(a.minWidth, b.minWidth), maxWidth: Math.max(a.maxWidth, b.maxWidth),
    minHeight: Math.min(a.minHeight, b.minHeight), maxHeight: Math.max(a.maxHeight, b.maxHeight) }
}

function spread(extents: Extent[]) {
  let ratio = 1
  for (const e of extents) ratio = Math.max(ratio, e.maxWidth / e.minWidth, e.maxHeight / e.minHeight)
  return (ratio - 1) * 100
}

function translated(section: PageSection, from: PagePattern, to: PagePattern, fit: boolean): PageSection['offset'] {
  const source = positionPattern(from, section.offset)
  function shift(a: GridMaster, b: GridMaster) {
    const x = (a.margins?.left ?? 0) - (b.margins?.left ?? 0)
    const y = (a.margins?.top ?? 0) - (b.margins?.top ?? 0)
    const endX = fit ? (b.margins?.right ?? 0) - (a.margins?.right ?? 0) : x
    const endY = fit ? (b.margins?.bottom ?? 0) - (a.margins?.bottom ?? 0) : y
    return { x, y, ...(endX === x ? {} : { endX }), ...(endY === y ? {} : { endY }) }
  }
  const base = shift(source.master, to.master)
  const result: NonNullable<PageSection['offset']> = { ...base }
  for (const side of ['left', 'right'] as const) {
    const delta = shift(source[side] ?? source.master, to[side] ?? to.master)
    if (delta.x !== base.x || delta.y !== base.y || delta.endX !== base.endX || delta.endY !== base.endY) result[side] = delta
  }
  return base.x || base.y || base.endX !== undefined || base.endY !== undefined || result.left || result.right ? result : undefined
}

function distance(a: Box, b: Box) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width), Math.abs(a.height - b.height),
    Math.abs(a.x + a.width - b.x - b.width), Math.abs(a.y + a.height - b.y - b.height))
}

function printable(m: GridMaster): Box {
  const x = m.margins?.left ?? 0
  const y = m.margins?.top ?? 0
  return { x, y, width: m.width - x - (m.margins?.right ?? 0), height: m.height - y - (m.margins?.bottom ?? 0) }
}

// Weights describe proportions. Check each physical edge, including unused
// tracks and the facing page, before trying the actual record sequence.
function trackDifference(a: readonly number[] | undefined, b: readonly number[] | undefined,
  count: number, gap: number, before: number, after: number) {
  if (!a && !b) return Math.abs(before - after)
  const available = (count - 1) * gap
  const unitA = (before - available) / (a ? a.reduce((x, y) => x + y, 0) : count)
  const unitB = (after - available) / (b ? b.reduce((x, y) => x + y, 0) : count)
  let difference = 0
  let edge = 0
  for (let i = 0; i < count; i++) {
    const size = unitA * (a?.[i] ?? 1) - unitB * (b?.[i] ?? 1)
    edge += size
    difference = Math.max(difference, Math.abs(size), Math.abs(edge))
  }
  return difference
}

function geometry(source: Group, target: Group, sections: PageSection[], fit: boolean) {
  let difference = 0
  for (const index of source.sections) {
    const section = sections[index]!
    const before = grids(positionPattern(source.pattern, section.offset))
    const after = grids(positionPattern(target.pattern, translated(section, source.pattern, target.pattern, fit)))
    for (const [i, grid] of after.entries()) {
      if (Object.values(grid.margins ?? {}).some(value => value < 0)) return Infinity
      const prior = before[i]!
      const a = printable(prior)
      const b = printable(grid)
      difference = Math.max(difference, distance(a, b),
        trackDifference(prior.rowWeights, grid.rowWeights, grid.rows, grid.rowGap ?? 0, a.height, b.height),
        trackDifference(prior.columnWeights, grid.columnWeights, grid.columns, grid.columnGap ?? 0, a.width, b.width))
    }
  }
  return difference
}

function samePage(a: CompositionPage, b: CompositionPage) {
  return a.number === b.number && a.master.width === b.master.width && a.master.height === b.master.height &&
    a.furniture === b.furniture && a.items.length === b.items.length && a.items.every((item, i) => {
      const other = b.items[i]!
      return other.record === item.record && other.row === item.row && other.column === item.column &&
        other.area === item.area && other.repeated === item.repeated && other.repeatDesign === item.repeatDesign
    })
}

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function safeArtwork(project: CompositionProject, before: CompositionPage, after: CompositionPage) {
  if (before.items.every((item, i) => distance(item, after.items[i]!) <= epsilon)) return true
  const { designs } = await materializeComposition(project, project.data, before)
  const moves = new Map<string, { x: number; y: number }>()
  const fixed: Box[] = []
  const moving: Box[] = []
  function check(name: string, cell?: Box, old?: Box) {
    if (name === 'blank') return true
    const design = designs[name]
    if (!design?.paint) return false
    const x = cell?.x ?? 0
    const y = cell?.y ?? 0
    const dx = x - (old?.x ?? 0)
    const dy = y - (old?.y ?? 0)
    for (const index of design.paint.indices) {
      const key = design.paint.source + ':' + index
      const prior = moves.get(key)
      if (prior && (Math.abs(dx - prior.x) > epsilon || Math.abs(dy - prior.y) > epsilon)) return false
      if (!prior) moves.set(key, { x: dx, y: dy })
    }
    const boxes = designBounds(design, x, y)
    if (!boxes) return false
    for (const box of boxes) {
      if (cell && old && distance(cell, old) > epsilon &&
          (box.x < x - epsilon || box.y < y - epsilon || box.x + box.width > x + cell.width + epsilon ||
            box.y + box.height > y + cell.height + epsilon)) return false
      if (Math.abs(dx) > epsilon || Math.abs(dy) > epsilon) moving.push(box)
      else fixed.push(box)
    }
    return true
  }
  if (after.furniture && !check(after.furniture.design)) return false
  for (const [index, item] of after.items.entries()) {
    if (!check(item.repeatDesign ?? item.record.design, item, before.items[index])) return false
  }
  // Moving cells are disjoint and all their marks fit inside their cells.
  for (const box of moving) for (const other of fixed) if (overlaps(box, other)) return false
  return true
}

/** Plan against independent page starts. A representative never becomes a
 * source, so any subset can be applied without a chain of approximations. */
export async function planPatternSharing<A>(project: PageLayoutProject<A>,
  options: number | { tolerance: number; sizeTolerance: number } = 3,
  signal?: AbortSignal, progress?: (done: number, total: number) => void): Promise<PatternSharingPlan<A>> {
  signal?.throwIfAborted()
  const { tolerance, sizeTolerance } = typeof options === 'number' ? { tolerance: options, sizeTolerance: 0 } : options
  if (!Number.isFinite(sizeTolerance) || sizeTolerance < 0) throw new RangeError('Invalid size tolerance')
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new RangeError('Invalid pattern tolerance')
  if (!canSharePatterns(project)) throw new Error('Expected independent pattern sections')
  const projection = layoutComposition(project)
  const { sections, patterns } = projection.data
  const pages = paginateComposition(projection.data)
  const groups = new Map<string, Group>()
  const bySection: CompositionPage[][] = []
  for (const [index, section] of sections.entries()) {
    const id = section.pattern
    if (!groups.has(id)) groups.set(id, { id, pattern: patterns[id]!, sections: [], pages: [] })
    groups.get(id)!.sections.push(index)
    bySection.push([])
  }
  for (const page of pages) {
    bySection[page.sectionIndex!]!.push(page)
    groups.get(page.pattern!)!.pages.push(page.number)
  }
  const matches: PatternMatch[] = []
  const reasons = new Map<string, PatternExclusion>()
  const buckets = new Map<string, Cluster[]>()
  const changes = new Map<string, { target: Group; fit: boolean }>()
  const targets = new Set<string>()
  const ordered = Array.from(groups.values()).sort((a, b) => b.pages.length - a.pages.length)
  for (const [i, source] of ordered.entries()) {
    progress?.(i, ordered.length)
    signal?.throwIfAborted()
    const { id, pattern } = source
    const single = pattern.master.rows * pattern.master.columns === 1
    const fields: Schema[] = []
    for (const index of source.sections) {
      const entry = schema(sections[index]!, single)
      if (entry && bySection[index]!.length) fields.push(entry)
    }
    if (fields.length !== source.sections.length || pattern.areas || projection.templates?.[id]) {
      reasons.set(id, 'custom')
      continue
    }
    const key = JSON.stringify([pattern.keep, pattern.repeat, pattern.spacing, grids(pattern).map(structure)])
    const shapes = buckets.get(key) ?? []
    const candidates = shapes.filter(item => item.members.every(member => fields.every(field => compatible(member, field, single))))
    reasons.set(id, candidates.length ? 'geometry' : shapes.length ? 'fields' : 'structure')
    const bounds = extents(source, sections)
    const choices = candidates.map(cluster => {
      const combined = bounds.map((b, i) => union(b, cluster.extents[i]!))
      const size = spread(combined)
      const target = cluster.group
      const ordinary = geometry(source, target, sections, false)
      const fits = sizeTolerance > 0 && size > epsilon && size <= sizeTolerance + epsilon &&
        fields.every(field => field.flexible) && cluster.members.every(member => member.flexible)
      const fit = ordinary > epsilon && fits && geometry(source, target, sections, true) <= epsilon
      const delta = fit ? 0 : ordinary
      return { cluster, target, combined, fit, size, delta }
    }).filter(o => o.delta <= (o.fit ? 0 : tolerance) + epsilon)
      .sort((a, b) => (a.delta <= epsilon && b.delta <= epsilon ? a.size - b.size : a.delta - b.delta))
    candidate: for (const { cluster, target, combined, fit, size, delta } of choices) {
      let difference = delta
      for (const index of source.sections) {
        const part = sections[index]!
        const original = bySection[index]!
        const next = { ...part, pattern: target.id, offset: translated(part, pattern, target.pattern, fit) }
        const trial = paginateComposition({ patterns, sections: [next] }, original[0]!.number)
        if (original.length !== trial.length || !original.every((p, j) => samePage(p, trial[j]!))) {
          reasons.set(id, 'pagination')
          continue candidate
        }
        for (const [j, page] of trial.entries()) {
          const prior = original[j]!
          for (const [k, item] of page.items.entries()) difference = Math.max(difference, distance(item, prior.items[k]!))
          if (difference > (fit ? 0 : tolerance) + epsilon) continue candidate
          if (!await safeArtwork(projection, prior, page)) {
            reasons.set(id, 'artwork')
            continue candidate
          }
          signal?.throwIfAborted()
        }
      }
      matches.push({ source: id, target: target.id, pages: source.pages, targetPages: target.pages,
        difference: difference <= epsilon ? 0 : difference, ...(fit ? { sizeDifference: size } : {}) })
      cluster.members.push(...fields)
      cluster.extents = combined
      changes.set(id, { target, fit })
      targets.add(target.id)
      break
    }
    if (!changes.has(id)) {
      shapes.push({ group: source, members: fields, extents: bounds })
      buckets.set(key, shapes)
    }
  }
  progress?.(ordered.length, ordered.length)
  signal?.throwIfAborted()
  const exclusions = ordered.filter(g => !changes.has(g.id) && !targets.has(g.id))
    .map(({ id, pages }) => ({ id, pages, reason: reasons.get(id)! }))
  return {
    count: Object.keys(patterns).length, pageCount: pages.length, matches, exclusions,
    apply(selected) {
      const definitions = { ...project.layout.patterns }
      const parts = sections.slice()
      const layout = { ...project.layout, patterns: definitions, sections: project.layout.sections.slice() }
      let changed = false
      for (const [id, { target, fit }] of changes) {
        if (selected && !selected.has(id)) continue
        changed = true
        delete definitions[id]
        for (const index of groups.get(id)!.sections) {
          const section = layout.sections[index]!
          if (section.kind !== 'pattern' || section.patternId !== id) throw new Error('Pattern section changed')
          const offset = translated(parts[index]!, patterns[id]!, target.pattern, fit)
          layout.sections[index] = { ...section, patternId: target.id, offset }
          parts[index] = { ...parts[index]!, pattern: target.id, offset }
        }
      }
      if (!changed) return project
      const output = paginateComposition({ patterns: definitions, sections: parts })
      if (output.length !== pages.length || !output.every((p, i) => p.sectionIndex === pages[i]!.sectionIndex && samePage(p, pages[i]!))) {
        throw new Error('Pattern sharing changed page contents')
      }
      return { ...project, layout }
    },
  }
}
