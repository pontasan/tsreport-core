import type { DxfRecord } from './document.js'
import { check, dxfValueType, type DxfGroup } from './groups.js'
import { dxfBinaryGroups, dxfSubclasses, dxfXData, type DxfExtendedData, type DxfSubclass } from './sections.js'
import { Fields, tag, whole } from './fields.js'
import { objectId } from './namedobjects.js'
import { writeApplications } from './symbols.js'
import type { DxfClass } from './classes.js'

export interface DxfProxyReference {
  code: 330 | 340 | 350 | 360
  handle: string
}

export interface DxfProxyBits {
  bytes: Uint8Array
  /** Count of meaningful bits, including a partially occupied final byte. */
  bits: number
  /** Separate byte observed after some byte-aligned group 161 payloads. */
  trailingByte?: number
}

export interface DxfBinaryProxy {
  storage: 'binary'
  sizeCodes: 'narrow' | 'wide'
  graphics?: Uint8Array
  payload: DxfProxyBits
  auxiliary?: DxfProxyBits
  references: readonly DxfProxyReference[]
  omitTerminator?: boolean
  original?: {
    version: number
    maintenance: number
    format: 0 | 1
    position: 'before' | 'after'
    signed?: boolean
  }
}

export interface DxfEmbeddedProxy {
  storage: 'embedded'
  version: number
  maintenance: number
  subclasses: readonly DxfSubclass[]
}

export interface DxfProxy {
  type: 'ACAD_PROXY_ENTITY' | 'ACAD_PROXY_OBJECT'
  classId: number
  legacyMarker?: boolean
  data: DxfBinaryProxy | DxfEmbeddedProxy
  xdata?: readonly DxfExtendedData[]
}

function length(f: Fields, code: number) {
  const n = f.take(code)
  if (code >= 160) {
    if (typeof n !== 'bigint' || n < 0n || n > BigInt(Number.MAX_SAFE_INTEGER)) throw new SyntaxError('Invalid DXF proxy length ' + code)
    return Number(n)
  }
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new SyntaxError('Invalid DXF proxy length ' + code)
  return n
}

function chunks(f: Fields, size: number, code: number, allowExtra: boolean) {
  const pieces: Uint8Array[] = []
  let total = 0
  while (f.is(code)) {
    const chunk = f.take(code)
    if (!(chunk instanceof Uint8Array) || !chunk.length || chunk.length > 127) throw new SyntaxError('Invalid DXF proxy chunk')
    total += chunk.length
    pieces.push(chunk)
  }
  if (total !== size && !(allowExtra && total === size + 1)) throw new SyntaxError('DXF proxy length mismatch at ' + code)
  const bytes = new Uint8Array(total)
  let at = 0
  for (const piece of pieces) { bytes.set(piece, at); at += piece.length }
  return bytes
}

function bits(f: Fields, code: number): DxfProxyBits {
  const count = length(f, code), size = Math.ceil(count / 8)
  const raw = chunks(f, size, code === 162 ? 311 : 310, code === 161 && count > 0 && count % 8 === 0)
  return raw.length === size ? { bits: count, bytes: raw } : { bits: count, bytes: raw.subarray(0, size), trailingByte: raw[size] }
}
function putLength(g: DxfGroup[], code: number, n: number) {
  whole(n, 0, code >= 160 ? Number.MAX_SAFE_INTEGER : 0xffffffff)
  g.push(tag(code, code >= 160 ? BigInt(n) : n))
}
function writeBytes(g: DxfGroup[], bytes: Uint8Array, code: number) {
  for (const part of dxfBinaryGroups(bytes, code)) g.push(part)
}
function writeBits(g: DxfGroup[], code: number, v: DxfProxyBits) {
  if (!(v.bytes instanceof Uint8Array) || Math.ceil(v.bits / 8) !== v.bytes.length) throw new RangeError('DXF proxy bit count mismatch')
  putLength(g, code, v.bits)
  let bytes = v.bytes
  if (v.trailingByte !== undefined) {
    if (code !== 161 || !v.bits || v.bits % 8) throw new RangeError('Invalid DXF proxy trailing byte')
    bytes = new Uint8Array(v.bytes.length + 1)
    bytes.set(v.bytes)
    bytes[v.bytes.length] = whole(v.trailingByte, 0, 255)
  }
  writeBytes(g, bytes, code === 162 ? 311 : 310)
}

function version(f: Fields, position: 'before' | 'after'): NonNullable<DxfBinaryProxy['original']> {
  const n = whole(f.number(95), -0x80000000, 0xffffffff)
  return { version: n & 65535, maintenance: n >>> 16, format: whole(f.number(70), 0, 1) as 0 | 1, position, signed: n < 0 }
}
function writeVersion(g: DxfGroup[], v: NonNullable<DxfBinaryProxy['original']>) {
  const packed = whole(v.maintenance, 0, 65535) * 65536 + whole(v.version, 0, 65535)
  g.push(tag(95, v.signed ? packed | 0 : packed), tag(70, whole(v.format, 0, 1)))
}
function pointer(code: number): code is DxfProxyReference['code'] {
  return code === 330 || code === 340 || code === 350 || code === 360
}
function validBody(group: DxfGroup) {
  const kind = dxfValueType(group.code)
  if (!kind || group.code <= 0 || group.code === 100 || group.code >= 1000) throw new RangeError('Invalid embedded DXF proxy field')
  check(group, kind, 'proxy')
  if (pointer(group.code)) objectId(String(group.value))
}
function binary(f: Fields, entity: boolean): DxfBinaryProxy {
  let original = f.is(95) ? version(f, 'before') : undefined
  const wide = entity ? f.is(160) : f.is(162) || f.is(161)
  const graphics = entity ? chunks(f, length(f, wide ? 160 : 92), 310, false) : undefined
  const auxiliary = wide && f.is(162) ? bits(f, 162) : undefined
  const payload = bits(f, wide ? 161 : 93)
  const references: DxfProxyReference[] = []
  while (f.is(330) || f.is(340) || f.is(350) || f.is(360)) {
    const code = f.is(330) ? 330 : f.is(340) ? 340 : f.is(350) ? 350 : 360
    const handle = f.text(code)
    objectId(handle)
    references.push({ code, handle })
  }
  const omitTerminator = !f.is(94)
  if (omitTerminator ? references.length !== 0 : f.number(94) !== 0) throw new SyntaxError('Invalid DXF proxy reference terminator')
  if (!original && f.is(95)) original = version(f, 'after')
  f.end()
  return { storage: 'binary', sizeCodes: wide ? 'wide' : 'narrow', graphics, auxiliary, payload, references, omitTerminator, original }
}

export function dxfProxy(r: DxfRecord): DxfProxy {
  if (r.type !== 'ACAD_PROXY_ENTITY' && r.type !== 'ACAD_PROXY_OBJECT') throw new RangeError('Expected DXF proxy')
  const entity = r.type === 'ACAD_PROXY_ENTITY'
  const spans = dxfSubclasses(r)
  const suffix = entity ? 'Entity' : 'Object'
  const at = spans.findIndex(s => s.name === 'AcDbProxy' + suffix || s.name === 'AcDbZombie' + suffix)
  if (at < 0) throw new SyntaxError('Missing DXF proxy marker')
  const marker = spans[at]!.name
  const f = new Fields(r, marker)
  if (f.number(90) !== (entity ? 498 : 499)) throw new SyntaxError('Invalid DXF proxy kind')
  const classId = whole(f.number(91), 500, 0x7fffffff)
  let data: DxfProxy['data']
  if (f.is(71)) {
    const version = whole(f.number(71), 0, 32767), maintenance = whole(f.number(97), 0, 0x7fffffff)
    if (f.number(70) !== 1) throw new SyntaxError('Invalid embedded DXF proxy format')
    f.end()
    const subclasses = spans.slice(at + 1)
    if (!subclasses.length) throw new SyntaxError('Empty embedded DXF proxy')
    for (const s of subclasses) {
      if (!s.name) throw new SyntaxError('Empty DXF proxy subclass')
      for (const g of s.groups) validBody(g)
    }
    data = { storage: 'embedded', version, maintenance, subclasses }
  } else {
    if (at + 1 !== spans.length) throw new SyntaxError('Unexpected DXF proxy subclass')
    data = binary(f, entity)
  }
  return { type: r.type, classId, legacyMarker: marker.startsWith('AcDbZombie'), data, xdata: dxfXData(r) }
}

export function dxfProxyFields(v: DxfProxy): DxfGroup[] {
  const entity = v.type === 'ACAD_PROXY_ENTITY', data = v.data
  if (!entity && v.type !== 'ACAD_PROXY_OBJECT') throw new RangeError('Invalid DXF proxy type')
  const marker = (v.legacyMarker ? 'AcDbZombie' : 'AcDbProxy') + (entity ? 'Entity' : 'Object')
  const g = [tag(100, marker), tag(90, entity ? 498 : 499), tag(91, whole(v.classId, 500, 0x7fffffff))]
  if (data.storage === 'embedded') {
    if (!data.subclasses.length) throw new RangeError('Empty embedded DXF proxy')
    g.push(tag(71, whole(data.version, 0, 32767)), tag(97, whole(data.maintenance, 0, 0x7fffffff)), tag(70, 1))
    for (const s of data.subclasses) {
      if (!s.name) throw new RangeError('Empty DXF proxy subclass')
      g.push(tag(100, s.name))
      for (const field of s.groups) { validBody(field); g.push({ ...field }) }
    }
  } else {
    if (data.storage !== 'binary') throw new RangeError('Invalid DXF proxy storage')
    const wide = data.sizeCodes === 'wide'
    if (!wide && data.sizeCodes !== 'narrow') throw new RangeError('Invalid DXF proxy length mode')
    if (data.original && data.original.position !== 'before' && data.original.position !== 'after') throw new RangeError('Invalid DXF proxy version position')
    if (data.original?.position === 'before') writeVersion(g, data.original)
    if (entity) {
      if (!(data.graphics instanceof Uint8Array)) throw new RangeError('Missing DXF proxy entity graphics')
      putLength(g, wide ? 160 : 92, data.graphics.length)
      writeBytes(g, data.graphics, 310)
    } else if (data.graphics !== undefined) throw new RangeError('Unexpected proxy object graphics')
    if (data.auxiliary) {
      if (!wide) throw new RangeError('Auxiliary data requires wide DXF proxy lengths')
      writeBits(g, 162, data.auxiliary)
    }
    writeBits(g, wide ? 161 : 93, data.payload)
    for (const ref of data.references) {
      if (!pointer(ref.code)) throw new RangeError('Invalid DXF proxy reference code')
      objectId(ref.handle)
      g.push(tag(ref.code, ref.handle))
    }
    if (!data.omitTerminator) g.push(tag(94, 0))
    else if (data.references.length) throw new RangeError('DXF proxy references require terminator')
    if (data.original?.position === 'after') writeVersion(g, data.original)
  }
  writeApplications(g, v.xdata)
  return g
}

export function proxySourceClass(v: DxfProxy, classes: readonly DxfClass[]) {
  const c = classes[v.classId - 500]
  if (!c || c.isEntity !== (v.type === 'ACAD_PROXY_ENTITY')) throw new RangeError('Invalid DXF application class ' + v.classId)
  return c
}

export function dxfProxyReferences(v: DxfProxy): DxfProxyReference[] {
  const result: DxfProxyReference[] = []
  if (v.data.storage === 'binary') {
    for (const ref of v.data.references) result.push({ ...ref })
  } else {
    for (const s of v.data.subclasses) for (const g of s.groups) if (pointer(g.code)) result.push({ code: g.code, handle: String(g.value) })
  }
  return result
}

/** Rebind explicit references. Opaque application bytes are not rewritten. */
export function dxfRebindProxy(v: DxfProxy, source: readonly DxfClass[], destination: readonly DxfClass[], handles: ReadonlyMap<string, string>): DxfProxy {
  const cls = proxySourceClass(v, source)
  let i = -1
  for (const [j, c] of destination.entries()) if (c.name === cls.name && c.className === cls.className && c.application === cls.application && c.isEntity === cls.isEntity) {
    if (i !== -1) throw new RangeError('Ambiguous DXF proxy application class')
    i = j
  }
  if (i < 0) throw new RangeError('Unregistered DXF proxy application class')
  const remap = (id: string) => {
    const key = objectId(id)
    if (key === '0') return id
    const value = handles.get(key)
    if (!value || objectId(value) === '0') throw new RangeError('Unmapped DXF proxy handle ' + id)
    return value
  }
  const mapGroup = (g: DxfGroup) => (g.code >= 330 && g.code <= 369) || (g.code >= 390 && g.code <= 399) || g.code === 480 || g.code === 481 || g.code === 1005 ? tag(g.code, remap(String(g.value))) : { ...g }
  const data = v.data.storage === 'binary' ?
    { ...v.data, references: v.data.references.map(ref => ({ ...ref, handle: remap(ref.handle) })) } :
    { ...v.data, subclasses: v.data.subclasses.map(s => ({ name: s.name, groups: s.groups.map(mapGroup) })) }
  const xdata = v.xdata?.map(x => ({ application: x.application, groups: x.groups.map(mapGroup) }))
  return { ...v, classId: i + 500, data, xdata }
}
