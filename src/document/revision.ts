import type { PageRecord } from '../layout/composition.js'
import { validatePageLayout, type PageLayoutProject, type LayoutDatasets } from './page-layout.js'

type Values = PageRecord['values']
export interface RevisionSource {
  fields: string[]
  key: string
  original: Values
  id: string
}
export type RevisionChange = {
  dataset: string
  listingId?: string
  index: number
  key: string
  field?: string
  kind: 'change' | 'conflict' | 'remove' | 'add' | 'move'
  before?: unknown
  local?: unknown
  incoming?: unknown
  conflict: boolean
}
export interface RevisionOptions {
  fields: string[]
  datasets: string[]
  appendTo?: string
  reorder?: boolean
  // A unique namespace for placements created by this import.
  batch: string
}
function productKey(row: Values, fields: string[]) {
  return JSON.stringify(fields.map(field => {
    const value = row[field]
    if (!Object.prototype.hasOwnProperty.call(row, field) || !(typeof value === 'string' && value.trim() || typeof value === 'number' && Number.isFinite(value)))
      throw new Error('Missing or invalid key: ' + field)
    return value
  }))
}
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.prototype.hasOwnProperty.call(b, key) && equal((a as Values)[key], (b as Values)[key]))
}
export function revisionRecords(datasets: LayoutDatasets, key: string): PageRecord[] {
  if (!Object.prototype.hasOwnProperty.call(datasets, key)) throw new Error('Unknown dataset: ' + key)
  const source = datasets[key]!
  if (Array.isArray(source)) return source
  return source.rows.map((values, i) => ({ design: 'blank', ...source.recordMetadata?.[i], values }))
}
export function storeRevisionRows(source: LayoutDatasets[string], rows: PageRecord[]) {
  return Array.isArray(source) ? rows : { ...source, rows: rows.map(row => row.values),
    recordMetadata: rows.map(({ values, ...meta }) => meta) }
}
export type RevisionDecision = 'accept' | 'keep' | 'defer' | 'vacate'
type RevisionItem = { record: PageRecord; order: number; changes: number[]; index: number }

// The input is a complete export for the selected datasets. A missing field
// leaves that field alone. A missing record is an explicit withdrawal proposal.
export function planRevision<A>(project: PageLayoutProject<A>, input: Values[], options: RevisionOptions) {
  const { fields, datasets, appendTo, reorder, batch } = options
  if (!fields.length || new Set(fields).size !== fields.length || !batch || !datasets.length ||
    new Set(datasets).size !== datasets.length || appendTo !== undefined && !datasets.includes(appendTo))
    throw new Error('Invalid revision scope')
  const incoming = new Map<string, { values: Values; order: number }>()
  for (const values of input) {
    const key = productKey(values, fields)
    if (incoming.has(key)) throw new Error('Duplicate source key: ' + key)
    incoming.set(key, { values, order: incoming.size })
  }
  const seen = new Set<string>()
  const changes: RevisionChange[] = []
  const groups = new Map<string, RevisionItem[]>()
  const used = new Set<string>()
  for (const data of Object.values(project.datasets)) {
    const records = Array.isArray(data) ? data : data.recordMetadata
    if (records) for (const row of records) if (row.revision) used.add(row.revision.id)
  }
  let sequence = 0
  function nextId() {
    let id: string
    do { id = batch + '-' + (++sequence) } while (used.has(id))
    return id
  }
  for (const dataset of datasets) {
    const items: RevisionItem[] = []
    groups.set(dataset, items)
    const rows = revisionRecords(project.datasets, dataset)
    let last = -1
    let moved = false
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]!
      const item: RevisionItem = { record: row, order: index, changes: [], index }
      items.push(item)
      if (row.heading || row.vacant) { last = -1; continue }
      const key = productKey(row.values, fields)
      const source = row.revision ?? { fields, key, original: { ...row.values }, id: nextId() }
      if (!equal(source.fields, fields) || source.key !== key) throw new Error('Changed identity: ' + key)
      seen.add(key)
      item.record = { ...row, revision: source }
      const match = incoming.get(key)
      if (!match) {
        item.changes.push(changes.length)
        changes.push({ dataset, index, listingId: source.id, key, kind: 'remove', conflict: !equal(source.original, row.values),
          before: source.original, local: row.values })
        continue
      }
      item.order = match.order
      if (last > item.order) moved = true
      last = item.order
      for (const [field, value] of Object.entries(match.values)) {
        const before = source.original[field]
        const local = row.values[field]
        if (equal(before, value)) continue
        const conflict = !equal(local, before) && !equal(local, value)
        item.changes.push(changes.length)
        changes.push({ dataset, index, field, key, listingId: source.id, kind: conflict ? 'conflict' : 'change', conflict,
          before, local, incoming: value })
      }
    }
    if (reorder && moved) changes.push({ dataset, index: -1, key: '', kind: 'move', conflict: false })
  }
  if (appendTo !== undefined) {
    const items = groups.get(appendTo)!
    const destinations = project.layout.sections.filter(s => s.kind === 'pattern' && (s.dataKey === appendTo || Object.values(s.areaDataKeys ?? {}).includes(appendTo)))
    const canAdd = destinations.length && destinations.every(section => {
      if (section.kind !== 'pattern') return false
      const pattern = project.layout.patterns[section.patternId]!
      if (!pattern.areas) return !!pattern.reports?.detail
      return pattern.areas.every(area => {
        const key = section.areaDataKeys?.[area.id] ?? section.dataKey
        return key !== appendTo || !!pattern.reports?.areas?.[area.id]?.detail
      })
    })
    const grouped = items.some(item => item.record.heading)
    for (const [key, { order, values }] of incoming) {
      if (seen.has(key)) continue
      if (grouped) throw new Error('Choose an ungrouped destination for additions')
      if (!canAdd) throw new Error('Use a shared report for new items without source artwork')
      const index = items.length
      if (reorder && items.length && items[items.length - 1]!.order > order &&
        !changes.some(c => c.dataset === appendTo && c.kind === 'move'))
        changes.push({ dataset: appendTo, index: -1, key: '', kind: 'move', conflict: false })
      const listingId = nextId()
      items.push({ index, order, changes: [changes.length], record: { design: 'blank', values,
        revision: { fields, key, original: { ...values }, id: listingId } } })
      changes.push({ dataset: appendTo, index, key, listingId, kind: 'add', conflict: false, incoming: values })
    }
  }
  function apply(decisions: readonly RevisionDecision[]) {
    if (decisions.length !== changes.length) throw new Error('Incomplete revision decisions')
    const next: PageLayoutProject<A> = { ...project, datasets: { ...project.datasets } }
    const sorted = new Set<string>()
    for (const [i, change] of changes.entries()) if (change.kind === 'move' && decisions[i] === 'accept') sorted.add(change.dataset)
    for (const [dataset, items] of groups) {
      const sort = sorted.has(dataset)
      const rows: PageRecord[] = []
      const run: { row: PageRecord; order: number; pinned: boolean }[] = []
      function flush() {
        const ordered = sort ? run.filter(item => !item.pinned).sort((a, b) => a.order - b.order) : run
        let index = 0
        for (const entry of run) rows.push(sort && entry.pinned ? entry.row : ordered[index++]!.row)
        run.length = 0
      }
      for (const item of items) {
        let row = item.record
        let omit = false
        for (const i of item.changes) {
          const change = changes[i]!
          const decision = decisions[i]
          if (row.locks?.length && change.kind==='remove' && (decision==='vacate'||decision==='accept'))
            throw new Error('Release the fixed placement before removing '+change.listingId)
          if (decision === 'vacate' && change.kind !== 'remove') throw new Error('Only withdrawn listings may be left vacant')
          if (change.kind === 'add') omit = decision !== 'accept'
          else if (change.kind === 'remove') {
            if (decision === 'accept') omit = true
            if (decision === 'vacate') row = { design: 'blank', values: {}, vacant: true, placement: row.placement }
          } else if (decision === 'accept' || decision === 'keep') {
            const name = change.field!
            const revision = row.revision!
            row = { ...row, revision: { ...revision, original: { ...revision.original, [name]: change.incoming } },
              values: decision === 'accept' ? { ...row.values, [name]: change.incoming } : row.values }
          }
        }
        if (omit) continue
        if (row.heading || row.vacant) { flush(); rows.push(row) }
        else run.push({ row, order: item.order, pinned: !!row.locks?.length || !incoming.has(row.revision!.key) })
      }
      flush()
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i]!.heading && (!rows[i + 1] || rows[i + 1]!.heading)) rows.splice(i, 1)
      }
      next.datasets[dataset] = storeRevisionRows(project.datasets[dataset]!, rows)
    }
    validatePageLayout(next)
    return next
  }
  return { changes, apply }
}

export function validateListingIds(datasets: LayoutDatasets) {
  const ids = new Set<string>()
  for (const data of Object.values(datasets)) {
    const rows = Array.isArray(data) ? data : data.recordMetadata
    if (!rows) continue
    for (const { revision } of rows) {
      if (!revision) continue
      if (!revision.id || ids.has(revision.id) || !revision.fields.length ||
          productKey(revision.original, revision.fields) !== revision.key) throw new Error('Invalid listing: ' + revision.id)
      ids.add(revision.id)
    }
  }
}
