import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { dxfXData } from './sections.js'
import { tag, whole } from './fields.js'
import { validateColumns, type DxfMTextColumns } from './mtext.js'

export interface DxfMTextXData {
  columns?: DxfMTextColumns
  links?: readonly string[]
  definedHeight?: number
  spacing?: { style: number; factor: number; flags: number }
  borders?: { flags: number; scale: number; handles: readonly string[] }
}

const sections = ['ACAD_MTEXT_TEXT_BORDERS', 'ACAD_MTEXT_COLUMN_INFO', 'ACAD_MTEXT_COLUMNS', 'ACAD_MTEXT_DEFINED_HEIGHT', 'MTEXT'] as const
function delim(name: string, end = false) { return name + (name === 'MTEXT' ? '' : '_') + (end ? 'END' : 'BEGIN') }

class Data {
  index = 0
  constructor(readonly g: DxfGroup[]) { }
  number(code: number) {
    const v = this.g[this.index++]
    if (v?.code !== code || typeof v.value !== 'number' || !Number.isFinite(v.value)) throw new SyntaxError('Expected DXF extended text code ' + code)
    return v.value
  }
  field(key: number, code = 1070) {
    if (this.number(1070) !== key) throw new SyntaxError('Expected DXF text property ' + key)
    return this.number(code)
  }
  handles(count: number, explicit: boolean) {
    const links: string[] = []
    for (let j = 0; j < count; j++) {
      if (explicit && this.number(1070) !== 5) throw new SyntaxError('Expected DXF border handle')
      const v = this.g[this.index++]
      if (v?.code !== 1005 || typeof v.value !== 'string') throw new SyntaxError('Missing DXF text handle')
      links.push(v.value)
    }
    return links
  }
}

export function dxfMTextXData(r: DxfRecord): DxfMTextXData {
  if (r.type !== 'MTEXT') throw new RangeError('Expected DXF MTEXT')
  const result: DxfMTextXData = {}
  const data = dxfXData(r).find(v => v.application === 'ACAD')
  if (!data) return result
  const d = new Data(data.groups), seen = new Set<string>()
  while (d.index < d.g.length) {
    const begin = d.g[d.index++]!
    if (begin.code !== 1000) continue
    const name = sections.find(k => delim(k) === begin.value)
    if (!name) continue
    if (seen.has(name)) throw new SyntaxError('Repeated DXF text section ' + name)
    seen.add(name)
    switch (name) {
      case 'ACAD_MTEXT_COLUMN_INFO': {
        const kind = d.field(75), autoHeight = whole(d.field(79), 0, 1) === 1, count = d.field(76), reversed = whole(d.field(78), 0, 1) === 1
        const width = d.field(48, 1040), gutter = d.field(49, 1040)
        let heights: number[] | undefined
        if (d.g[d.index]?.code === 1070) {
          const size = whole(d.field(50), 0, 32767)
          heights = []
          for (let i = 0; i < size; i++)heights.push(d.number(1040))
        }
        result.columns = { kind, count, autoHeight, reversed, width, gutter, heights }
        validateColumns(result.columns)
        break
      }
      case 'ACAD_MTEXT_COLUMNS': result.links = d.handles(whole(d.field(47), 1, 32767) - 1, false); break
      case 'ACAD_MTEXT_DEFINED_HEIGHT': result.definedHeight = d.field(46, 1040); break
      case 'ACAD_MTEXT_TEXT_BORDERS': result.borders = { flags: d.field(80), scale: d.field(46, 1040), handles: d.handles(whole(d.field(81), 0, 32767), true) }; break
      case 'MTEXT': result.spacing = { style: d.field(73), factor: d.field(44, 1040), flags: d.field(74) }; break
    }
    const end = d.g[d.index++]
    if (end?.code !== 1000 || end.value !== delim(name, true)) throw new SyntaxError('Unclosed DXF text section ' + name)
  }
  return result
}

/** One ACAD application group. The link count includes the current record. */
export function dxfMTextXDataFields(e: DxfMTextXData): DxfGroup[] {
  const out: DxfGroup[] = []
  function field(key: number, n: number, code = 1070) { out.push(tag(1070, key), tag(code, n)) }
  for (const name of sections) {
    const start = out.length
    out.push(tag(1000, delim(name)))
    switch (name) {
      case 'ACAD_MTEXT_COLUMN_INFO': {
        const c = e.columns
        if (!c) break
        validateColumns(c)
        field(75, c.kind); field(79, +c.autoHeight); field(76, c.count); field(78, +c.reversed)
        field(48, c.width, 1040); field(49, c.gutter, 1040)
        if (c.heights) {
          field(50, c.heights.length)
          for (const h of c.heights) out.push(tag(1040, h))
        }
        break
      }
      case 'ACAD_MTEXT_COLUMNS':
        if (e.links) {
          field(47, e.links.length + 1)
          for (const handle of e.links) out.push(tag(1005, handle))
        }
        break
      case 'ACAD_MTEXT_DEFINED_HEIGHT':
        if (e.definedHeight !== undefined) field(46, e.definedHeight, 1040)
        break
      case 'ACAD_MTEXT_TEXT_BORDERS':
        if (e.borders) {
          field(80, e.borders.flags); field(46, e.borders.scale, 1040); field(81, e.borders.handles.length)
          for (const handle of e.borders.handles) out.push(tag(1070, 5), tag(1005, handle))
        }
        break
      case 'MTEXT':
        if (e.spacing) { field(73, e.spacing.style); field(44, e.spacing.factor, 1040); field(74, e.spacing.flags) }
        break
    }
    if (out.length === start + 1) out.pop()
    else out.push(tag(1000, delim(name, true)))
  }
  if (out.length) out.unshift(tag(1001, 'ACAD'))
  return out
}

export function dxfMTextColumnRecords(record: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord[] {
  const records = [record], seen = new Set([record.start])
  for (const id of dxfMTextXData(record).links ?? []) {
    const r = index.get(id.toUpperCase().replace(/^0+(?=.)/, ''))
    if (r?.type !== 'MTEXT' || seen.has(r.start)) throw new SyntaxError('Invalid DXF linked text ' + id)
    seen.add(r.start)
    records.push(r)
  }
  return records
}
