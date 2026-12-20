import type { DxfDocument, DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { dxfRecords, dxfSections, dxfValue } from './document.js'

export interface DxfContainer {
  name: string
  header: DxfRecord
  records: DxfRecord[]
  end: DxfRecord
}

function containers(doc: DxfDocument, section: string, open: string, close: string): DxfContainer[] {
  const result: DxfContainer[] = []
  let header: DxfRecord | undefined
  let records: DxfRecord[] = []
  for (const record of dxfRecords(doc, section)) {
    if (record.type === open) {
      if (header) throw new SyntaxError('Nested DXF ' + open)
      header = record
    } else if (record.type === close) {
      if (!header) throw new SyntaxError('Unexpected DXF ' + close)
      const name = dxfValue(header, 2)
      if (typeof name !== 'string') throw new SyntaxError('Missing DXF ' + open + ' name')
      result.push({ name, header, records, end: record })
      header = undefined
      records = []
    } else {
      if (!header) throw new SyntaxError('Unexpected DXF record outside ' + open)
      records.push(record)
    }
  }
  if (header) throw new SyntaxError('Missing DXF ' + close)
  return result
}

export function dxfBlocks(doc: DxfDocument): DxfContainer[] {
  return containers(doc, 'BLOCKS', 'BLOCK', 'ENDBLK')
}
export function dxfTables(doc: DxfDocument): DxfContainer[] {
  return containers(doc, 'TABLES', 'TABLE', 'ENDTAB')
}

export interface DxfExtendedData {
  application: string
  groups: DxfGroup[]
}
export function dxfXData(record: DxfRecord): DxfExtendedData[] {
  const items: DxfExtendedData[] = []
  let current: DxfExtendedData | undefined
  let depth = 0
  for (const g of record.groups) {
    if (g.code === 999) continue
    if (g.code === 1001 && depth === 0) {
      if (typeof g.value !== 'string' || !g.value) throw new SyntaxError('Invalid DXF application name')
      current = { application: g.value, groups: [] }
      items.push(current)
    } else if (current) {
      if (g.code < 1000) throw new SyntaxError('Unexpected group after DXF extended data')
      if (g.code === 1002) {
        if (g.value === '{') depth++
        else if (g.value === '}' && depth > 0) depth--
        else throw new SyntaxError('Invalid DXF extended data list')
      }
      current.groups.push(g)
    }
  }
  if (depth) throw new SyntaxError('Unclosed DXF extended data list')
  return items
}

/** Keep dictionary order and distinguish ownership from pointer references. */
export function dxfHandles(doc: DxfDocument): Map<string, DxfRecord> {
  const index = new Map<string, DxfRecord>()
  for (const section of ['TABLES', 'BLOCKS', 'ENTITIES', 'OBJECTS']) {
    for (const r of dxfRecords(doc, section)) {
      const id = dxfValue(r, r.type === 'DIMSTYLE' ? 105 : 5)
      if (id === undefined) continue
      if (typeof id !== 'string' || !/^[a-f0-9]{1,16}$/i.test(id)) throw new SyntaxError('Invalid DXF object handle')
      const key = BigInt('0x' + id).toString(16).toUpperCase()
      if (index.has(key)) throw new SyntaxError('Duplicate DXF handle ' + id)
      index.set(key, r)
    }
  }
  return index
}

export function dxfBinaryGroups(bytes: Uint8Array, code = 310): DxfGroup[] {
  if (!Number.isInteger(code) || !((code >= 310 && code <= 319) || code === 1004)) throw new RangeError('Invalid DXF binary group')
  const groups: DxfGroup[] = []
  for (let i = 0; i < bytes.length; i += 127)groups.push({ code, value: new Uint8Array(bytes.subarray(i, i + 127)) })
  return groups
}

export function dxfThumbnail(doc: DxfDocument): Uint8Array | undefined {
  const section = dxfSections(doc).find(s => s.name === 'THUMBNAILIMAGE')
  if (!section) return undefined
  const body = doc.groups.slice(section.content, section.end).filter(g => g.code !== 999)
  const size = body[0]
  if (size?.code !== 90 || typeof size.value !== 'number') throw new SyntaxError('Missing DXF thumbnail size')
  let count = 0
  const chunks: Uint8Array[] = []
  for (let i = 1; i < body.length; i++) {
    const g = body[i]!
    if (g.code !== 310 || !(g.value instanceof Uint8Array)) throw new SyntaxError('Invalid DXF thumbnail group')
    count += g.value.length
    chunks.push(g.value)
  }
  if (count !== size.value) throw new SyntaxError('DXF thumbnail length mismatch: declared ' + size.value + ', read ' + count)
  const result = new Uint8Array(count)
  let at = 0
  for (const data of chunks) { result.set(data, at); at += data.length }
  return result
}
export function setDxfThumbnail(doc: DxfDocument, bytes: Uint8Array | null): void {
  const sections = dxfSections(doc)
  const section = sections.find(s => s.name === 'THUMBNAILIMAGE')
  const next = sections.find(s => s.name === 'ACDSDATA')
  const at = section?.start ?? next?.start ?? doc.groups.findIndex(g => g.code === 0 && String(g.value).trim().toUpperCase() === 'EOF')
  const replacement: DxfGroup[] = bytes === null ? [] : [
    { code: 0, value: 'SECTION' }, { code: 2, value: 'THUMBNAILIMAGE' }, { code: 90, value: bytes.length },
    ...dxfBinaryGroups(bytes), { code: 0, value: 'ENDSEC' }]
  doc.groups = doc.groups.slice(0, at).concat(replacement, doc.groups.slice(section ? section.end + 1 : at))
}

export interface DxfSequence {
  header: DxfRecord
  children: DxfRecord[]
  end?: DxfRecord
}

/** Pass one ENTITIES list or one block's records. Do not merge spaces. */
export function dxfSequences(records: readonly DxfRecord[]): DxfSequence[] {
  const result: DxfSequence[] = []
  for (let i = 0; i < records.length; i++) {
    const header = records[i]!
    const children: DxfRecord[] = []
    if (header.type === 'SEQEND') throw new SyntaxError('Unexpected DXF SEQEND')
    const child = header.type === 'POLYLINE' ? 'VERTEX'
      : header.type === 'INSERT' && dxfValue(header, 66) === 1 ? 'ATTRIB' : undefined
    if (child) {
      while (records[i + 1]?.type === child) children.push(records[++i]!)
      const end = records[++i]
      if (end?.type !== 'SEQEND') throw new SyntaxError('Missing DXF SEQEND for ' + header.type)
      result.push({ header, children, end })
    } else {
      result.push({ header, children })
    }
  }
  return result
}

export interface DxfSubclass {
  name: string
  groups: DxfGroup[]
}

/** Return all named subclass spans, including repeated markers. */
export function dxfSubclasses(record: DxfRecord): DxfSubclass[] {
  const result: DxfSubclass[] = []
  let span: DxfSubclass | undefined
  for (const group of record.groups) {
    if (group.code === 1001) break
    if (group.code === 100) {
      if (typeof group.value !== 'string') throw new SyntaxError('Invalid DXF subclass marker')
      span = { name: group.value, groups: [] }
      result.push(span)
    } else if (span) {
      span.groups.push(group)
    }
  }
  return result
}

/** Return names and handles in file order, excluding the extension dictionary. */
export function dxfDictionary(record: DxfRecord): Map<string, string> {
  const entries = new Map<string, string>()
  const span = dxfSubclasses(record).find(s => s.name === 'AcDbDictionary')
  if (!span && record.type !== 'DICTIONARY') throw new RangeError('Expected DXF dictionary')
  let name: string | undefined
  for (const g of span?.groups ?? record.groups) {
    if (g.code === 3) {
      if (name !== undefined || typeof g.value !== 'string' || entries.has(g.value)) {
        throw new SyntaxError('Invalid DXF dictionary key')
      }
      name = g.value
    } else if (name !== undefined && (g.code === 350 || g.code === 360)) {
      if (typeof g.value !== 'string') throw new SyntaxError('Invalid DXF dictionary handle')
      entries.set(name, g.value)
      name = undefined
    }
  }
  if (name !== undefined) throw new SyntaxError('Missing DXF dictionary handle')
  return entries
}
