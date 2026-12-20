import { replaceDxfRecord, type DxfRecord } from './document.js'
import type { DxfDocument } from './groups.js'
import { replaceGraphics } from './proxygraphics.js'
import { modelerStorage, storageFields, type DxfModelerStorage } from './modeler.js'
import { isSurface } from './surfaces.js'

export interface DxfSatHeader {
  version: number
  /** Zero when the writer uses a data terminator instead of a record count. */
  recordCount: number
  entityCount: number
  flags: number
  source?: { producer: string; system: string; date: string; units: number; resolution: number; normalTolerance: number; prefixed: boolean }
  /** Original header lines preserve precision and padding of unchanged values. */
  spelling?: readonly string[]
}
export type DxfSatToken = { space?: string } & (
  | { kind: 'number'; value: number; spelling?: string }
  | { kind: 'reference'; value: number }
  | { kind: 'word' | 'string'; value: string }
  | { kind: 'open' | 'close' }
)
export interface DxfSatRecord {
  type: string
  sequence?: number
  tokens: DxfSatToken[]
  space?: string
  afterSequence?: string
  beforeEnd?: string
}
export interface DxfSatDocument {
  header: DxfSatHeader
  records: DxfSatRecord[]
  endMarker: boolean
  beforeMarker?: string
  trailing?: string
}

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/
const typeName = /^[a-zA-Z_][a-zA-Z0-9_-]*$/
const endMarker = 'End-of-ACIS-data'

function integer(n: number, min = 0) {
  if (!Number.isSafeInteger(n) || n < min) throw new RangeError('Invalid SAT integer')
  return n
}
function number(s: string) {
  if (!decimal.test(s) || !Number.isFinite(Number(s))) throw new SyntaxError('Invalid SAT number')
  return Number(s)
}
function natural(s: string) {
  if (!/^\d+$/.test(s)) throw new SyntaxError('Invalid SAT count')
  return integer(Number(s))
}
function spaces(v: string) {
  if (/[^ \n]/.test(v)) throw new SyntaxError('Invalid SAT spacing')
  return v
}
class Cursor {
  pos = 0
  constructor(readonly text: string) { }
  space() {
    const start = this.pos
    while (this.text[this.pos] === ' ' || this.text[this.pos] === '\n') this.pos++
    return this.text.slice(start, this.pos)
  }
  word() {
    const start = this.pos
    while (this.pos < this.text.length && !/[ #{}\n]/.test(this.text[this.pos]!)) this.pos++
    if (start === this.pos) throw new SyntaxError('Missing SAT field')
    return this.text.slice(start, this.pos)
  }
  string(prefix: boolean) {
    if (prefix && this.text[this.pos++] !== '@') throw new SyntaxError('Expected SAT string length')
    const length = natural(this.word())
    if (length === 0) return ''
    if (this.text[this.pos++] !== ' ' || length > this.text.length - this.pos) throw new SyntaxError('Truncated SAT string')
    const s = this.text.slice(this.pos, this.pos + length)
    this.pos += length
    return s
  }
}
function header(lines: readonly string[]): DxfSatHeader {
  const parts = lines[0]?.trim().split(/ +/)
  if (!parts || parts.length !== 4) throw new SyntaxError('Invalid SAT header')
  const h: DxfSatHeader = { version: natural(parts[0]!), recordCount: natural(parts[1]!), entityCount: natural(parts[2]!), flags: natural(parts[3]!) }
  if (h.version >= 400) {
    if (lines.length < 3) throw new SyntaxError('Missing SAT source header')
    const c = new Cursor(lines[1]!)
    c.space()
    const prefixed = c.text[c.pos] === '@'
    const producer = c.string(prefixed)
    c.space()
    const system = c.string(prefixed)
    c.space()
    const date = c.string(prefixed)
    c.space()
    if (c.pos !== c.text.length) throw new SyntaxError('Unexpected SAT source fields')
    const values = lines[2]!.trim().split(/ +/)
    if (values.length !== 3) throw new SyntaxError('Invalid SAT tolerances')
    h.source = { producer, system, date, prefixed, units: number(values[0]!), resolution: number(values[1]!), normalTolerance: number(values[2]!) }
  }
  return h
}
function headerLines(h: DxfSatHeader, count: number) {
  const n = h.recordCount === 0 ? 0 : count
  const result = [[integer(h.version), n, integer(h.entityCount), integer(h.flags)].join(' ')]
  const source = h.source
  if (h.version >= 400) {
    if (!source) throw new RangeError('Missing SAT source header')
    const label = (s: string) => (source.prefixed ? '@' : '') + s.length + (s ? ' ' + s : '')
    const values = [source.units, source.resolution, source.normalTolerance]
    if (!values.every(Number.isFinite)) throw new RangeError('Invalid SAT tolerance')
    result.push([source.producer, source.system, source.date].map(label).join(' '), values.join(' '))
  } else if (source) throw new RangeError('Unexpected SAT source header')
  if (h.spelling) {
    const old = header(h.spelling)
    if (old.version === h.version && old.recordCount === n && old.entityCount === h.entityCount && old.flags === h.flags) result[0] = h.spelling[0]!
    if (old.source && source) {
      const a = old.source
      if (a.prefixed === source.prefixed && a.producer === source.producer && a.system === source.system && a.date === source.date) result[1] = h.spelling[1]!
      if (a.units === source.units && a.resolution === source.resolution && a.normalTolerance === source.normalTolerance) result[2] = h.spelling[2]!
    }
  }
  if (result.some(l => /[^\x20-\x7e]/.test(l))) throw new SyntaxError('Invalid SAT header character')
  return result
}

function token(c: Cursor, space: string): DxfSatToken {
  const ch = c.text[c.pos]
  if (ch === '{' || ch === '}') {
    c.pos++
    return { kind: ch === '{' ? 'open' : 'close', space }
  }
  if (ch === '@') return { kind: 'string', value: c.string(true), space }
  const word = c.word()
  if (word.startsWith('$')) {
    if (!/^\$(?:-1|\d+)$/.test(word)) throw new SyntaxError('Invalid SAT reference')
    return { kind: 'reference', value: integer(Number(word.slice(1)), -1), space }
  }
  if (decimal.test(word)) return { kind: 'number', value: number(word), spelling: word, space }
  return { kind: 'word', value: word, space }
}
function checkReferences(records: readonly DxfSatRecord[]) {
  for (const r of records) {
    for (const t of r.tokens) if (t.kind === 'reference' && integer(t.value, -1) >= records.length) throw new RangeError('Missing SAT reference ' + t.value)
  }
}
/** Parse record boundaries independently of line boundaries, including counted strings and nested subtypes. */
export function readSatText(text: string): DxfSatDocument {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (lines.some(l => /[^\x20-\x7e]/.test(l))) throw new SyntaxError('Expected printable SAT text')
  const h = header(lines)
  const lineCount = h.source ? 3 : 1
  h.spelling = lines.slice(0, lineCount)
  const c = new Cursor(lines.slice(lineCount).join('\n'))
  const records: DxfSatRecord[] = []
  const doc: DxfSatDocument = { header: h, records, endMarker: false }
  while (true) {
    const space = c.space()
    if (c.pos === c.text.length) { doc.trailing = space; break }
    let type = c.word()
    if (type === endMarker) {
      doc.beforeMarker = space
      doc.endMarker = true
      doc.trailing = c.space()
      if (c.pos !== c.text.length) throw new SyntaxError('Unexpected data after SAT terminator')
      break
    }
    let sequence: number | undefined, afterSequence: string | undefined
    if (/^-\d+$/.test(type)) {
      sequence = natural(type.slice(1))
      afterSequence = c.space()
      type = c.word()
    }
    if (!typeName.test(type)) throw new SyntaxError('Invalid SAT type ' + type)
    const tokens: DxfSatToken[] = []
    let depth = 0
    for (; ;) {
      const sep = c.space()
      if (c.text[c.pos] === '#') {
        if (depth) throw new SyntaxError('Unclosed SAT subtype')
        c.pos++
        records.push({ type, tokens, space, sequence, afterSequence, beforeEnd: sep })
        break
      }
      if (c.pos >= c.text.length) throw new SyntaxError('Unterminated SAT record')
      const t = token(c, sep)
      if (t.kind === 'open') depth++
      if (t.kind === 'close' && --depth < 0) throw new SyntaxError('Unexpected SAT subtype end')
      tokens.push(t)
    }
  }
  if (h.recordCount && h.recordCount !== records.length) throw new SyntaxError('SAT record count mismatch')
  if (!h.recordCount && !doc.endMarker) throw new SyntaxError('Missing SAT data terminator')
  checkReferences(records)
  return doc
}
function emitToken(t: DxfSatToken): string {
  switch (t.kind) {
    case 'number':
      if (!Number.isFinite(t.value)) throw new RangeError('Invalid SAT number')
      if (t.spelling !== undefined && decimal.test(t.spelling) && Object.is(Number(t.spelling), t.value)) return t.spelling
      return Object.is(t.value, -0) ? '-0' : String(t.value)
    case 'reference': return '$' + integer(t.value, -1)
    case 'string':
      if (/[^\x20-\x7e\n]/.test(t.value)) throw new RangeError('Invalid SAT string')
      return '@' + t.value.length + (t.value ? ' ' + t.value : '')
    case 'word':
      if (!t.value || /^[\$@]|[^\x21-\x7e]|[{}#]/.test(t.value) || decimal.test(t.value)) throw new RangeError('Invalid SAT word')
      return t.value
    case 'open': return '{'
    case 'close': return '}'
    default: throw new RangeError('Unknown SAT field')
  }
}
export function writeSatText(doc: DxfSatDocument): string {
  checkReferences(doc.records)
  if ((!doc.header.recordCount || !doc.records.length) && !doc.endMarker) throw new RangeError('Missing SAT data terminator')
  const parts = headerLines(doc.header, doc.records.length).join('\n')
  const out: string[] = [parts, '\n']
  for (const [i, r] of doc.records.entries()) {
    if (!typeName.test(r.type) || r.type === endMarker) throw new RangeError('Invalid SAT record type')
    out.push(spaces(r.space ?? (i ? '\n' : '')))
    if (r.sequence !== undefined) out.push('-' + integer(r.sequence), spaces(r.afterSequence ?? ' '))
    out.push(r.type)
    let depth = 0
    let adjacent = false
    for (const t of r.tokens) {
      if (t.kind === 'open') depth++
      if (t.kind === 'close' && --depth < 0) throw new RangeError('Unexpected SAT subtype end')
      const sep = spaces(t.space ?? ' ')
      if (!sep && !adjacent && t.kind !== 'open' && t.kind !== 'close') throw new RangeError('Missing SAT field separator')
      out.push(sep, emitToken(t))
      adjacent = t.kind === 'open' || t.kind === 'close'
    }
    if (depth) throw new RangeError('Unclosed SAT subtype')
    out.push(spaces(r.beforeEnd ?? ' '), '#')
  }
  if (doc.endMarker) out.push(spaces(doc.beforeMarker ?? (doc.records.length ? '\n' : '')), endMarker)
  out.push(spaces(doc.trailing ?? ''))
  return out.join('')
}

// Group-string escaping is handled by the DXF codec, outside this involution.
function exchange(line: string) {
  if (/[^\x20-\x7e]/.test(line)) throw new RangeError('Invalid SAT storage character')
  return line.replace(/[!-~]/g, ch => String.fromCharCode(159 - ch.charCodeAt(0)))
}
export function dxfSat(r: DxfRecord): DxfSatDocument {
  if (!isSurface(r.type) && r.type !== 'BODY' && r.type !== '3DSOLID' && r.type !== 'REGION') throw new RangeError('Expected DXF modeler geometry')
  const model = modelerStorage(r)
  if (model.storage !== 'inline' || model.modelerVersion !== 1) throw new RangeError('Expected inline DXF modeler version 1')
  return readSatText(model.lines.map(exchange).join('\n'))
}
export function dxfSatStorage(doc: DxfSatDocument): Extract<DxfModelerStorage, { storage: 'inline' }> {
  return { storage: 'inline', modelerVersion: 1, lines: writeSatText(doc).split('\n').map(exchange) }
}

/** Replace only the inline modeler fields. The common entity data and later subclasses keep their order. */
export function setDxfSat(doc: DxfDocument, r: DxfRecord, value: DxfSatDocument): void {
  dxfSat(r)
  const start = r.groups.findIndex(g => g.code === 100 && g.value === 'AcDbModelerGeometry')
  const groups = r.groups.slice(0, start)
  for (const g of storageFields(dxfSatStorage(value))) groups.push(g)
  let i = start + 1
  while (i < r.groups.length && r.groups[i]!.code !== 100 && r.groups[i]!.code !== 1001) {
    if (r.groups[i]!.code === 999) groups.push(r.groups[i]!)
    i++
  }
  for (; i < r.groups.length; i++)groups.push(r.groups[i]!)
  replaceDxfRecord(doc, r, replaceGraphics({ ...r, groups }, null))
}
