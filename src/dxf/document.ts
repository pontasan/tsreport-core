import type { DxfDocument, DxfGroup, DxfValue } from './groups.js'

export interface DxfSection {
  name: string
  /** Index of the SECTION group. */
  start: number
  /** First group after the section name. */
  content: number
  /** Index of ENDSEC, excluded from the body. */
  end: number
}
export interface DxfRecord {
  type: string
  start: number
  end: number
  /** Includes the leading type group. The objects are shared with the document. */
  groups: DxfGroup[]
}

function keyword(g: DxfGroup): string {
  if (typeof g.value !== 'string' || !g.value.trim()) throw new SyntaxError('Expected DXF name')
  return g.value.trim().toUpperCase()
}

/** Check framing without imposing a list of permitted application records. */
export function dxfSections(doc: DxfDocument): DxfSection[] {
  const sections: DxfSection[] = []
  const groups = doc.groups
  let open: DxfSection | undefined
  let done = false
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]!
    if (g.code === 999) continue
    if (done) throw new SyntaxError('Unexpected DXF group after EOF at group ' + i)
    if (g.code !== 0) {
      if (!open) throw new SyntaxError('Expected DXF SECTION at group ' + i)
      continue
    }
    switch (keyword(g)) {
      case 'SECTION': {
        if (open) throw new SyntaxError('Nested DXF SECTION at group ' + i)
        const start = i
        do { i++ } while (groups[i]?.code === 999)
        if (groups[i]?.code !== 2) throw new SyntaxError('Missing DXF section name at group ' + i)
        open = { name: keyword(groups[i]!), start, content: i + 1, end: -1 }
        break
      }
      case 'ENDSEC':
        if (!open) throw new SyntaxError('Unexpected DXF ENDSEC at group ' + i)
        open.end = i
        sections.push(open)
        open = undefined
        break
      case 'EOF':
        if (open) throw new SyntaxError('Missing ENDSEC for DXF section ' + open.name)
        done = true
        break
      default:
        if (!open) throw new SyntaxError('DXF record outside SECTION at group ' + i)
    }
  }
  if (!done) throw new SyntaxError('Missing DXF EOF')
  return sections
}

/** HEADER variables begin at 9. Entities, tables, blocks and objects begin at 0. */
export function dxfRecords(doc: DxfDocument, section = 'ENTITIES'): DxfRecord[] {
  const result: DxfRecord[] = []
  for (const s of dxfSections(doc)) {
    if (s.name !== section.toUpperCase()) continue
    const marker = s.name === 'HEADER' ? 9 : 0
    for (let start = s.content; start < s.end;) {
      const g = doc.groups[start]!
      if (g.code !== marker) { start++; continue }
      let end = start + 1
      while (end < s.end && doc.groups[end]!.code !== marker) end++
      result.push({ type: keyword(g), start, end, groups: doc.groups.slice(start, end) })
      start = end
    }
  }
  return result
}

export function dxfHeader(doc: DxfDocument, name: string): DxfGroup[] {
  const found = dxfRecords(doc, 'HEADER').find(r => r.type === name.toUpperCase())
  return found ? found.groups.slice(1).filter(g => g.code !== 999) : []
}

export function setDxfHeader(doc: DxfDocument, name: string, values: readonly DxfGroup[]): void {
  if (!/^\$[^\s\0]+$/.test(name) || !values.length || values.some(v => v.code === 0 || v.code === 9)) {
    throw new RangeError('Invalid DXF header variable ' + name)
  }
  const section = dxfSections(doc).find(s => s.name === 'HEADER')
  if (!section) {
    doc.groups.unshift({ code: 0, value: 'SECTION' }, { code: 2, value: 'HEADER' }, { code: 0, value: 'ENDSEC' })
  }
  const record = dxfRecords(doc, 'HEADER').find(r => r.type === name.toUpperCase())
  if (record) {
    const comments = record.groups.filter(g => g.code === 999)
    doc.groups.splice(record.start + 1, record.end - record.start - 1, ...values, ...comments)
  } else {
    doc.groups.splice(section ? section.end : 2, 0, { code: 9, value: name }, ...values)
  }
}

export function dxfVersion(doc: DxfDocument): string {
  const version = dxfHeader(doc, '$ACADVER')[0]?.value
  if (version === undefined) return ''
  if (typeof version !== 'string') throw new SyntaxError('Invalid $ACADVER')
  return version.trim().toUpperCase()
}

/** Resolves the nth occurrence, including repeated vertices and subclass markers. */
export function dxfValue(record: DxfRecord, code: number, occurrence = 0): DxfValue | undefined {
  for (const g of record.groups) if (g.code === code && occurrence-- === 0) return g.value
  return undefined
}

/** Splice any record, without an argument-count limit on large meshes. */
export function replaceDxfRecord(doc: DxfDocument, record: DxfRecord, replacement: readonly DxfGroup[]): void {
  if (record.end - record.start !== record.groups.length ||
    !record.groups.every((g, i) => doc.groups[record.start + i] === g)) throw new Error('Stale DXF record')
  const groups = doc.groups.slice(0, record.start).concat(replacement, doc.groups.slice(record.end))
  dxfSections({ ...doc, groups })
  doc.groups = groups
}
