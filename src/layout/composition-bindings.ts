import { sourceValue } from './composition.js'
import { decodeJpegToRgba } from '../image/jpeg-decoder.js'
import { decodePng } from '../image/png-parser.js'
import { equalImageBytes } from './composition-fields.js'
import { sourceFields, type PageExtraction } from './composition-source.js'
import type { CompositionPage } from './composition.js'

/** Element IDs are local to one finalized cell, in visible source paint order. */
export type CompositionMark = [id: number, x: number, y: number, width: number, height: number, text: string | null]
export type CompositionCell = { cell: number; marks: CompositionMark[] }
export type CompositionBinding = { cell: number; role: string; ids: (number | number[])[] }

export function compositionCells(sheet: PageExtraction, page: CompositionPage): CompositionCell[] {
  const cells: CompositionCell[] = []
  for (const [cell, record] of sheet.records.entries()) {
    if (record.heading) continue
    const item = page.items[cell]!
    if (item.record.design !== record.design) throw new Error('Changed composition cell order')
    const fields = sourceFields(sheet.designs[record.design]!)
    const marks: CompositionMark[] = []
    for (const [id, f] of fields.entries()) {
      marks.push([id, Math.round((f.x + f.width / 2) * 1000 / item.width),
        Math.round((f.y + f.height / 2) * 1000 / item.height),
        Math.round(f.width * 1000 / item.width), Math.round(f.height * 1000 / item.height),
        f.element.type === 'image' ? null : sourceValue(sheet.designs[record.design]!, record, f.path, f.name)])
    }
    if (marks.length) cells.push({ cell, marks })
  }
  return cells
}

export type CompositionImageStat = [cell: number, id: number, occurrences: number, width: number, height: number,
  transparent: 0 | 1, luminanceDeviation: number | null]

function raster(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const { width, height, rgba } = decodeJpegToRgba(bytes)
    return { width, height, pixels: rgba }
  }
  return decodePng(bytes)
}

type ImageGroup = { bytes: Uint8Array; count: number; width: number; height: number; alpha: 0 | 1; deviation: number | null }

function measureImage(bytes: Uint8Array, groups: Map<string, ImageGroup[]>): ImageGroup {
  const { pixels, width, height } = raster(bytes)
  let weight = 0, sum = 0, squares = 0, hash = 0
  let alpha: 0 | 1 = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!, a = pixels[i + 3]!
    hash = Math.imul(hash, 31) + ((r << 24) | (g << 16) | (b << 8) | a) | 0
    if (a !== 255) alpha = 1
    const y = .2126 * r + .7152 * g + .0722 * b
    const w = a / 255
    weight += w
    sum += w * y
    squares += w * y * y
  }
  // Keep compressed references only. Confirm pixel equality within each bucket.
  const key = width + '/' + height + '/' + hash
  const bucket = groups.get(key)
  if (bucket) for (const prior of bucket) {
    if (equalImageBytes(bytes, prior.bytes) || equalImageBytes(pixels, raster(prior.bytes).pixels)) return prior
  }
  const deviation = weight ? Math.round(Math.sqrt(Math.max(0, squares / weight - (sum / weight) ** 2))) : null
  const group = { bytes, count: 0, width, height, alpha, deviation }
  if (bucket) bucket.push(group)
  else groups.set(key, [group])
  return group
}

/** Page-wide image observations keyed by the same local IDs as compositionCells. */
export function compositionImageStats(sheet: PageExtraction): CompositionImageStat[] {
  const groups = new Map<string, ImageGroup[]>()
  const resources = new Map<string, ImageGroup>()
  const entries: { cell: number; id: number; group: ImageGroup }[] = []
  for (const [cell, record] of sheet.records.entries()) {
    if (record.heading) continue
    for (const [id, field] of sourceFields(sheet.designs[record.design]!).entries()) {
      if (field.element.type !== 'image') continue
      const name = record.values[field.name] as string
      let group = resources.get(name)
      if (!group) {
        group = measureImage(sheet.images[name]!, groups)
        resources.set(name, group)
      }
      group.count++
      entries.push({ cell, id, group })
    }
  }
  return entries.map(({ cell, id, group: g }) => [cell, id, g.count, g.width, g.height, g.alpha, g.deviation])
}

/** Validate the complete response before mutating any source field or record. */
export function compositionBindingIssue(cells: readonly CompositionCell[], bindings: readonly CompositionBinding[]): string | undefined {
  const source = new Map<number, CompositionMark[]>()
  for (const c of cells) source.set(c.cell, c.marks)
  const roles = new Set<string>()
  const conflicts = new Set<string>()
  const issues = new Set<string>()
  const used = new Set<string>()
  for (const { cell, role, ids } of bindings) {
    const marks = source.get(cell)
    if (!marks) { issues.add('Unknown cell ' + cell); continue }
    if (!/^[a-z][a-zA-Z0-9]{0,63}$/.test(role) || role === 'text' || role === 'image' || role in Object.prototype) {
      issues.add('Invalid role ' + role)
      continue
    }
    const key = cell + ':' + role
    if (roles.has(key) || !ids.length) conflicts.add(key)
    roles.add(key)
    for (const item of ids) {
      if (Array.isArray(item) && item.some(id => marks[id]?.[5] === '')) issues.add('Empty text fragment for ' + key)
      if (Array.isArray(item) && (item.length < 2 || role === 'photo')) issues.add('Invalid text group for ' + key)
    }
    for (const id of ids.flat()) {
      if (!Number.isSafeInteger(id) || !marks[id]) {
        issues.add('Unknown element ' + cell + ':' + id)
        continue
      }
      if ((marks[id]![5] === null) !== (role === 'photo')) issues.add('Wrong element type for ' + key + ':' + id)
      const element = cell + ':' + id
      if (used.has(element)) issues.add('Repeated element ' + element)
      used.add(element)
    }
  }
  if (conflicts.size) {
    const keys = Array.from(conflicts)
    const rest = keys.length > 64 ? ' and ' + (keys.length - 64) + ' more' : ''
    issues.add('Expected one nonempty list for ' + keys.slice(0, 64).join(', ') + rest +
      '. Return each cell and role only once. List all corresponding IDs in reading order in that single entry.')
  }
  if (issues.size) return Array.from(issues).slice(-64).join('\n')
}

/** Bind an unlabelled extraction. Unselected runs keep their independent source keys. */
export function bindCompositionCells(sheet: PageExtraction, page: CompositionPage, bindings: readonly CompositionBinding[]): void {
  if (sheet.fields.length || sheet.records.some(r => sheet.designs[r.design]!.directFields)) {
    throw new Error('Expected an unlabelled composition')
  }
  const issue = compositionBindingIssue(compositionCells(sheet, page), bindings)
  if (issue) throw new Error(issue)
  const changes = new Map<number, Map<string, string>>()
  const sources = new Map<number, ReturnType<typeof sourceFields>>()
  const groups = new Map<number, Record<string, { paths: string[]; pieces: string[] }>>()
  for (const { cell, role, ids } of bindings) {
    const record = sheet.records[cell]!
    let fields = sources.get(cell)
    if (!fields) {
      fields = sourceFields(sheet.designs[record.design]!)
      sources.set(cell, fields)
      changes.set(cell, new Map())
    }
    for (const [i, id] of ids.entries()) {
      const name = i ? role + '_' + (i + 1) : role
      if (Object.prototype.hasOwnProperty.call(record.values, name)) throw new Error('Existing composition field ' + name)
      if (Array.isArray(id)) {
        const parts = id.map(index => fields![index]!)
        if (!groups.has(cell)) groups.set(cell, Object.create(null))
        groups.get(cell)![name] = { paths: parts.map(p => p.path), pieces: parts.map(p => record.values[p.name] as string) }
        for (const part of parts) changes.get(cell)!.set(part.name, name)
      } else changes.get(cell)!.set(fields[id]!.name, name)
    }
  }
  for (const record of sheet.records) {
    if (!record.heading) sheet.designs[record.design]!.directFields = true
  }
  for (const [cell, names] of changes) {
    const record = sheet.records[cell]!
    const design = sheet.designs[record.design]!
    const fields = design.fields
    if (groups.has(cell)) {
      design.textGroups = groups.get(cell)!
      record.groupedText = true
    }
    const values: Record<string, unknown> = {}
    let images = 0
    let texts = 0
    for (const path of Object.keys(fields)) {
      const old = fields[path]!
      let name = names.get(old)
      if (name === undefined) {
        const image = old === 'image' || old.startsWith('image_')
        const n = image ? ++images : ++texts
        name = (image ? 'image' : 'text') + (n === 1 ? '' : '_' + n)
      }
      values[name] = design.textGroups?.[name]?.pieces.join('') ?? record.values[old]
      fields[path] = name
    }
    record.values = values
  }
}
