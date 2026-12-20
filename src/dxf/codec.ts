import type { DxfDocument, DxfGroup, DxfReadOptions, DxfValue, DxfWriteOptions } from './groups.js'
import { check, kind, hex, parseValue } from './groups.js'
import { encoding, latinBytes, packString, stringBytes, unpackString } from './strings.js'
import { dxfHeader, dxfVersion } from './document.js'

// This byte sequence is required verbatim by the exchange format.
const signature = new TextEncoder().encode('AutoCAD Binary DXF\r\n\x1a\0')

interface SourceRow extends DxfGroup {
  raw: string
}
interface SourceFormat {
  rows: WeakMap<DxfGroup, SourceRow>
  prefix: string
  suffix: string
  charset: string
  eol: string
}
const utf8 = new TextEncoder()
const formats = new WeakMap<DxfDocument, SourceFormat>()

function textGroups(input: string, options: DxfReadOptions, source?: SourceFormat): DxfGroup[] {
  let pos = input.charCodeAt(0) === 0xfeff ? 1 : 0
  const groups: DxfGroup[] = []
  let line = 1
  function next(): string {
    const start = pos
    while (pos < input.length && input.charCodeAt(pos) !== 10 && input.charCodeAt(pos) !== 13) pos++
    const value = input.slice(start, pos)
    if (pos < input.length && input[pos++] === '\r' && input[pos] === '\n') pos++
    return value
  }
  while (pos < input.length) {
    const start = pos
    const raw = next().trim()
    if ((!raw || raw === '\x1a') && pos === input.length) {
      if (source) source.suffix = input.slice(start)
      break
    }
    if (!/^\d+$/.test(raw)) throw new SyntaxError('Invalid DXF code at line ' + line)
    const code = Number(raw)
    if (pos >= input.length) throw new SyntaxError('Missing DXF value at line ' + (line + 1))
    const type = kind(code, false, options)
    const rawValue = next()
    const value = parseValue(rawValue, type, line + 1)
    const group = { code, value }
    check(group, type, 'line ' + (line + 1))
    if (source) source.rows.set(group, {
      code, value: value instanceof Uint8Array ? value.slice() : value,
      raw: input.slice(start, pos),
    })
    groups.push(group)
    line += 2
  }
  return groups
}

function readBinary(b: Uint8Array, options: DxfReadOptions): DxfDocument {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let at = signature.length
  // The first group is 0 (SECTION or EOF). The next byte is either the high
  // byte of the code or the first character of the value.
  const width = b[at + 1] === 0 ? 2 : 1
  const groups: DxfGroup[] = []
  function take(n: number): number {
    const offset = at
    at += n
    if (at > b.length) throw new RangeError('Truncated binary DXF at byte ' + offset)
    return offset
  }
  while (at < b.length) {
    const start = at
    let code = width === 1 ? view.getUint8(take(1)) : view.getUint16(take(2), true)
    if (width === 1 && code === 255) code = view.getUint16(take(2), true)
    const type = kind(code, true, options)
    let value: DxfValue
    switch (type) {
      case 'string': {
        const end = b.indexOf(0, at)
        if (end < 0) throw new RangeError('Unterminated DXF string at byte ' + at)
        value = latinBytes(b.subarray(at, end))
        at = end + 1
        break
      }
      case 'binary': {
        const length = view.getUint8(take(1))
        const from = take(length)
        value = new Uint8Array(b.subarray(from, at))
        break
      }
      case 'boolean': {
        const flag = view.getUint8(take(1))
        if (flag > 1) throw new RangeError('Invalid DXF boolean at byte ' + (at - 1))
        value = flag === 1
        break
      }
      case 'double': value = view.getFloat64(take(8), true); break
      case 'int64': value = view.getBigInt64(take(8), true); break
      case 'int32': {
        value = view.getInt32(take(4), true)
        break
      }
      case 'int16': value = view.getInt16(take(2), true); break
    }
    const group = { code, value }
    check(group, type, 'byte ' + start)
    groups.push(group)
  }
  return { format: 'binary', groups, binaryCodeWidth: width }
}

function page(doc: DxfDocument): string {
  const v = dxfHeader(doc, '$DWGCODEPAGE')[0]?.value
  if (v === undefined) return ''
  if (typeof v !== 'string') throw new SyntaxError('Invalid DXF $DWGCODEPAGE')
  return v
}

function codeWidth(doc: DxfDocument, version: string): 1 | 2 {
  if (!version) return doc.binaryCodeWidth ?? 2
  if (!/^AC\d{4}$/.test(version) || version < 'AC1006') throw new RangeError('Binary DXF requires R10 or later')
  return version < 'AC1012' ? 1 : 2
}

function ascii(s: string, options: DxfReadOptions, prefix = ''): DxfDocument {
  const source: SourceFormat | undefined = options.preserveFormatting ? {
    rows: new WeakMap(), prefix, suffix: '', charset: '', eol: /\r\n|\r|\n/.exec(s)?.[0] ?? '\r\n',
  } : undefined
  const doc: DxfDocument = { format: 'ascii', groups: textGroups(s, options, source) }
  if (source) formats.set(doc, source)
  if (/\x1a(?:\r\n?|\n)?$/.test(s)) doc.dosEof = true
  return doc
}
export function readDxf(input: string | Uint8Array | ArrayBuffer, options: DxfReadOptions = {}): DxfDocument {
  let doc: DxfDocument
  if (typeof input === 'string') {
    if (options.preserveFormatting) throw new TypeError('DXF formatting requires byte input')
    doc = ascii(input, options)
  } else {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input)
    if (signature.every((v, i) => b[i] === v)) doc = readBinary(b, options)
    else {
      const bom = b[0] === 239 && b[1] === 187 && b[2] === 191
      doc = ascii(latinBytes(bom ? b.subarray(3) : b), options, bom ? '\xef\xbb\xbf' : '')
    }
  }
  const version = dxfVersion(doc)
  if (doc.format === 'binary' && doc.binaryCodeWidth !== codeWidth(doc, version)) {
    throw new SyntaxError('DXF version and binary group width disagree')
  }
  const charset = encoding(version, page(doc), options.encoding)
  const source = formats.get(doc)
  if (source) source.charset = encoding(version, page(doc))
  for (const g of doc.groups) {
    if (typeof g.value !== 'string') continue
    unpackString(g, charset, typeof input !== 'string', doc.format === 'ascii')
    if (source) source.rows.get(g)!.value = g.value
  }
  return doc
}

export class Sink {
  bytes = new Uint8Array(4096)
  view = new DataView(this.bytes.buffer)
  size = 0
  space(n: number): number {
    const p = this.size
    this.size += n
    if (this.size > this.bytes.length) {
      const bytes = new Uint8Array(Math.max(this.size, this.bytes.length * 2))
      bytes.set(this.bytes)
      this.bytes = bytes
      this.view = new DataView(bytes.buffer)
    }
    return p
  }
  put(b: Uint8Array): void {
    const p = this.space(b.length)
    this.bytes.set(b, p)
  }
  byte(n: number): void {
    const p = this.space(1)
    this.bytes[p] = n
  }
  word(n: number): void {
    const p = this.space(2)
    this.view.setUint16(p, n, true)
  }
}

function binary(doc: DxfDocument, options: DxfWriteOptions): Uint8Array {
  const version = dxfVersion(doc)
  const width = codeWidth(doc, version)
  const charset = encoding(version, page(doc))
  const sink = new Sink()
  sink.put(signature)
  for (const g of doc.groups) {
    const type = kind(g.code, true, options)
    check(g, type, 'byte ' + sink.size)
    if (width === 1 && g.code < 255) sink.byte(g.code)
    else {
      if (width === 1) sink.byte(255)
      sink.word(g.code)
    }
    const v = g.value
    switch (type) {
      case 'string': {
        sink.put(stringBytes(g, charset))
        sink.byte(0)
        break
      }
      case 'binary': {
        const data = v as Uint8Array
        sink.byte(data.length)
        sink.put(data)
        break
      }
      case 'boolean': sink.byte(v ? 1 : 0); break
      case 'double': {
        const p = sink.space(8)
        sink.view.setFloat64(p, v as number, true)
        break
      }
      case 'int64': {
        const p = sink.space(8)
        sink.view.setBigInt64(p, v as bigint, true)
        break
      }
      case 'int32': {
        const p = sink.space(4)
        sink.view.setInt32(p, v as number, true)
        break
      }
      case 'int16': sink.word(v as number); break
    }
  }
  return sink.bytes.slice(0, sink.size)
}

function numberText(value: number): string {
  if (Object.is(value, -0)) return '-0.0'
  return String(value)
}
function sameValue(a: DxfValue, b: DxfValue): boolean {
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    return a.length === b.length && a.every((v, i) => v === b[i])
  }
  return Object.is(a, b)
}

function textOutput(doc: DxfDocument, options: DxfWriteOptions, source?: SourceFormat): string {
  const version = dxfVersion(doc)
  const charset = encoding(version, page(doc))
  if (source && source.charset !== charset) throw new RangeError('DXF formatting requires unchanged encoding')
  const eol = options.lineEnding ?? source?.eol ?? '\r\n'
  if (eol !== '\r\n' && eol !== '\r' && eol !== '\n') throw new RangeError('Invalid DXF line ending')
  const rows: string[] = source ? [source.prefix] : []
  for (const g of doc.groups) {
    const type = kind(g.code, false, options)
    check(g, type, 'group ' + rows.length)
    const v = g.value
    const original = source?.rows.get(g)
    if (original && original.code === g.code && sameValue(original.value, v)) {
      rows.push(original.raw)
      if (!/[\r\n]$/.test(original.raw) && g !== doc.groups[doc.groups.length - 1]) rows.push(eol)
      continue
    }
    // A JavaScript string has no legacy byte encoding. Emit CIF for legacy
    // Unicode so UTF-8 encoding this result also makes a valid exchange file.
    const line = typeof v === 'string' ? packString(g, charset === 'utf-8' ? charset : 'ascii').replace(/[\x00-\x1f^]/g, ch => ch === '^' ? '^ ' : '^' + String.fromCharCode(ch.charCodeAt(0) + 64))
      : typeof v === 'boolean' ? v ? '1' : '0'
        : typeof v === 'number' ? numberText(v)
          : typeof v === 'bigint' ? String(v) : hex(v)
    const row = String(g.code).padStart(3, ' ') + eol + line + eol
    rows.push(source ? latinBytes(utf8.encode(row)) : row)
  }
  if (source && !!doc.dosEof === source.suffix.includes('\x1a')) rows.push(source.suffix)
  else if (doc.dosEof) rows.push('\x1a' + eol)
  return rows.join('')
}

export function writeDxfText(doc: DxfDocument, options: Omit<DxfWriteOptions, 'format'> = {}): string {
  return textOutput(doc, options)
}

export function writeDxf(doc: DxfDocument, options: DxfWriteOptions = {}): Uint8Array {
  const format = options.format ?? doc.format
  if (format === 'binary') return binary(doc, options)
  if (format !== 'ascii') throw new RangeError('Invalid DXF format')
  const source = options.lineEnding === undefined ? formats.get(doc) : undefined
  if (source) {
    const raw = textOutput(doc, options, source)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    return bytes
  }
  return utf8.encode(writeDxfText(doc, options))
}
