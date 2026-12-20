import { Sink } from './codec.js'
import { whole } from './fields.js'
import type { DxfPoint3 } from './primitivegeometry.js'
import type { DxfDocument } from './groups.js'
import type { DxfRecord } from './document.js'
import { dxfModelerPayload } from './modeler.js'
import { setDxfModelerPayload } from './modeleredit.js'

export type DxfSabSignature = 'ACIS BinaryFile' | 'ASM BinaryFile4' | 'ASM BinaryFile8'
export type DxfSabToken =
  | { tag: 2 | 3 | 5 | 6 | 12; value: number }
  | { tag: 4 | 21; value: number | bigint }
  | { tag: 23; value: bigint }
  | { tag: 7 | 8 | 9 | 13 | 14 | 18; value: string }
  | { tag: 10 | 11 | 15 | 16 }
  | { tag: 19 | 20; value: DxfPoint3 }
  | { tag: 22; value: [number, number] }
export interface DxfSabRecord {
  /** Subidentifiers followed by the leaf identifier. */
  name: readonly string[]
  tokens: DxfSabToken[]
}
export interface DxfSabDocument {
  signature: DxfSabSignature
  version: number
  recordCount: number
  entityCount: number
  flags: number | bigint
  producer: string
  system: string
  date: string
  units: number
  resolution: number
  normalTolerance: number
  records: DxfSabRecord[]
  endMarker: 'End-of-ASM-data' | 'End-of-ACIS-data' | null
  markerComponents?: readonly string[]
  terminatedMarker?: boolean
}

const decode = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }), encode = new TextEncoder()
function width(signature: string) {
  if (signature === 'ASM BinaryFile8') return 8
  if (signature === 'ASM BinaryFile4' || signature === 'ACIS BinaryFile') return 4
  throw new SyntaxError('Unknown SAB signature')
}
function safe(v: number | bigint) {
  const n = Number(v)
  if (!Number.isSafeInteger(n)) throw new RangeError('SAB index outside safe integer range')
  return n
}
function finite(n: number) {
  if (!Number.isFinite(n)) throw new RangeError('Invalid SAB coordinate')
  return n
}
class Reader {
  at = 0
  view: DataView
  wide = false
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  next(n: number) {
    const start = this.at
    if (n < 0 || n > this.bytes.length - start) throw new SyntaxError('Truncated SAB field at ' + start)
    this.at += n
    return start
  }
  byte() { return this.bytes[this.next(1)]! }
  expect(tag: number) { if (this.byte() !== tag) throw new SyntaxError('Expected SAB tag ' + tag) }
  int() { return this.wide ? this.view.getBigInt64(this.next(8), true) : this.view.getInt32(this.next(4), true) }
  uint() { return this.wide ? this.view.getBigUint64(this.next(8), true) : this.view.getUint32(this.next(4), true) }
  double() { return finite(this.view.getFloat64(this.next(8), true)) }
  text(n: number) {
    const start = this.next(n)
    return decode.decode(this.bytes.subarray(start, this.at))
  }
  headerString() { this.expect(7); return this.text(this.byte()) }
  headerDouble() { this.expect(6); return this.double() }
  field(tag: number): DxfSabToken {
    switch (tag) {
      case 2: return { tag, value: this.byte() }
      case 3: return { tag, value: this.view.getInt16(this.next(2), true) }
      case 4: case 21: return { tag, value: this.int() }
      case 5: return { tag, value: finite(this.view.getFloat32(this.next(4), true)) }
      case 6: return { tag, value: this.double() }
      case 7: case 13: case 14: return { tag, value: this.text(this.byte()) }
      case 8: return { tag, value: this.text(this.view.getUint16(this.next(2), true)) }
      case 9: case 18: return { tag, value: this.text(safe(this.uint())) }
      case 10: case 11: case 15: case 16: return { tag }
      case 12: return { tag, value: safe(this.int()) }
      case 19: case 20: return { tag, value: [this.double(), this.double(), this.double()] }
      case 22: return { tag, value: [this.double(), this.double()] }
      case 23: return { tag, value: this.view.getBigInt64(this.next(8), true) }
      default: throw new SyntaxError('Unknown SAB tag ' + tag + ' at ' + (this.at - 1))
    }
  }
}
function check(doc: DxfSabDocument) {
  whole(doc.recordCount, 0, Number.MAX_SAFE_INTEGER)
  if (!doc.records.length && doc.endMarker === null) throw new SyntaxError('Missing SAB data')
  if (doc.endMarker === null) {
    if (doc.recordCount === 0 || doc.terminatedMarker) throw new SyntaxError('Missing SAB end marker')
  } else if (doc.endMarker !== 'End-of-ASM-data' && doc.endMarker !== 'End-of-ACIS-data') throw new SyntaxError('Invalid SAB end marker')
  if (doc.markerComponents && (doc.markerComponents.join('-') !== doc.endMarker || doc.markerComponents.some(n => !n))) throw new SyntaxError('Invalid SAB end marker components')
  for (const row of doc.records) {
    const type = row.name.join('-')
    if (!row.name.length || row.name.some(n => !n) || type === 'End-of-ASM-data' || type === 'End-of-ACIS-data') throw new SyntaxError('Invalid SAB identifier')
    let depth = 0
    for (const t of row.tokens) {
      if (t.tag === 15) depth++
      if (t.tag === 16 && --depth < 0) throw new SyntaxError('Unexpected SAB subtype end')
      if (t.tag === 12 && (t.value < -1 || t.value >= doc.records.length || !Number.isSafeInteger(t.value))) throw new RangeError('Missing SAB pointer target')
    }
    if (depth) throw new SyntaxError('Unclosed SAB subtype')
  }
}

export function readSab(bytes: Uint8Array): DxfSabDocument {
  const r = new Reader(bytes)
  const signature = r.text(15) as DxfSabSignature
  r.wide = width(signature) === 8
  const doc: DxfSabDocument = {
    signature, version: safe(r.uint()), recordCount: safe(r.uint()), entityCount: safe(r.uint()), flags: r.uint(),
    producer: r.headerString(), system: r.headerString(), date: r.headerString(),
    units: r.headerDouble(), resolution: r.headerDouble(), normalTolerance: r.headerDouble(), records: [], endMarker: null
  }
  while (r.at < bytes.length) {
    const name: string[] = []
    while (bytes[r.at] === 14) { r.at++; name.push(r.text(r.byte())) }
    r.expect(13)
    name.push(r.text(r.byte()))
    const type = name.join('-')
    if (type === 'End-of-ASM-data' || type === 'End-of-ACIS-data') {
      if (name.length !== 4) doc.markerComponents = name
      doc.endMarker = type
      if (r.at < bytes.length) { r.expect(17); doc.terminatedMarker = true }
      if (r.at !== bytes.length) throw new SyntaxError('Trailing SAB data')
      break
    }
    const tokens: DxfSabToken[] = []
    for (let tag = r.byte(); tag !== 17; tag = r.byte())tokens.push(r.field(tag))
    doc.records.push({ name, tokens })
  }
  if (doc.recordCount && doc.recordCount !== doc.records.length) throw new SyntaxError('SAB record count mismatch')
  check(doc)
  return doc
}

class Writer extends Sink {
  wide = false
  integer(v: number | bigint, unsigned = false, wide = this.wide) {
    if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new RangeError('Invalid SAB integer')
    if (wide) {
      const n = BigInt(v)
      if ((unsigned ? BigInt.asUintN(64, n) : BigInt.asIntN(64, n)) !== n) throw new RangeError('SAB 64-bit integer out of range')
      const p = this.space(8)
      if (unsigned) this.view.setBigUint64(p, n, true)
      else this.view.setBigInt64(p, n, true)
    } else {
      const p = this.space(4)
      if (unsigned) this.view.setUint32(p, whole(Number(v), 0, 0xffffffff), true)
      else this.view.setInt32(p, whole(Number(v), -0x80000000, 0x7fffffff), true)
    }
  }
  double(v: number) {
    const p = this.space(8)
    this.view.setFloat64(p, finite(v), true)
  }
  text(tag: number, s: string) {
    if (typeof s !== 'string') throw new TypeError('Expected SAB string')
    const bytes = encode.encode(s)
    if (decode.decode(bytes) !== s) throw new RangeError('Invalid SAB Unicode')
    if (tag === 8) this.word(whole(bytes.length, 0, 65535))
    else if (tag === 9 || tag === 18) this.integer(bytes.length, true)
    else this.byte(whole(bytes.length, 0, 255))
    this.put(bytes)
  }
  field(t: DxfSabToken) {
    this.byte(t.tag)
    switch (t.tag) {
      case 2: this.byte(whole(t.value, 0, 255)); break
      case 3: this.word(whole(t.value, -32768, 32767)); break
      case 4: case 12: case 21: this.integer(t.value); break
      case 5: {
        const p = this.space(4)
        this.view.setFloat32(p, finite(Math.fround(t.value)), true)
        break
      }
      case 6: this.double(t.value); break
      case 7: case 8: case 9: case 13: case 14: case 18: this.text(t.tag, t.value); break
      case 10: case 11: case 15: case 16: break
      case 19: case 20: case 22:
        if (t.value.length !== (t.tag === 22 ? 2 : 3)) throw new RangeError('Invalid SAB vector size')
        for (const v of t.value) this.double(v)
        break
      case 23: this.integer(t.value, false, true); break
      default: throw new RangeError('Unknown SAB token')
    }
  }
  identifier(name: readonly string[]) {
    for (let j = 0; j < name.length; j++)this.field({ tag: j === name.length - 1 ? 13 : 14, value: name[j]! })
  }
}

export function writeSab(doc: DxfSabDocument): Uint8Array {
  check(doc)
  const w = new Writer()
  w.wide = width(doc.signature) === 8
  w.put(encode.encode(doc.signature))
  w.integer(doc.version, true)
  w.integer(doc.recordCount ? doc.records.length : 0, true)
  w.integer(doc.entityCount, true)
  w.integer(doc.flags, true)
  for (const value of [doc.producer, doc.system, doc.date]) w.field({ tag: 7, value })
  for (const value of [doc.units, doc.resolution, doc.normalTolerance]) w.field({ tag: 6, value })
  for (const r of doc.records) {
    w.identifier(r.name)
    for (const t of r.tokens) w.field(t)
    w.byte(17)
  }
  if (doc.endMarker) {
    w.identifier(doc.markerComponents ?? doc.endMarker.split('-'))
    if (doc.terminatedMarker) w.byte(17)
  }
  return w.bytes.slice(0, w.size)
}

export function dxfSab(doc: DxfDocument, r: DxfRecord): DxfSabDocument {
  const data = dxfModelerPayload(doc, r)
  if (!data) throw new SyntaxError('Missing linked DXF shape')
  return readSab(data.bytes)
}
export function setDxfSab(doc: DxfDocument, r: DxfRecord, value: DxfSabDocument): void {
  setDxfModelerPayload(doc, r, writeSab(value))
}
