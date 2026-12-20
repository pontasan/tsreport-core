import { Fields, tag, point, whole } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { writeApplications } from './symbols.js'
import type { DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import type { DxfRecord } from './document.js'

export interface DxfEmbeddedData {
  bytes: Uint8Array
  /** Full chunk size or original lengths for irregular group 310 runs. */
  chunks?: number | readonly number[]
  xdata?: readonly DxfExtendedData[]
}
export type DxfOleFrame = DxfEmbeddedData & {
  version: number
  omitEnd?: boolean
} & (
    | { type: 'OLEFRAME' }
    | { type: 'OLE2FRAME'; label: string; upperLeft: DxfPoint; lowerRight: DxfPoint; objectType: 1 | 2 | 3; paper?: boolean; group73?: number }
  )
export interface DxfVbaProject extends DxfEmbeddedData {
  type: 'VBA_PROJECT'
}

export interface DxfOleEnvelope {
  marker: 0x5580 | 0x5581
  upperLeft: DxfPoint
  upperRight: DxfPoint
  lowerRight: DxfPoint
  lowerLeft: DxfPoint
  /** Preserve the 26 bytes between the corners and the size. */
  properties: Uint8Array
  /** Difference between the recorded content length and the actual length. */
  sizeDelta?: number
  content: Uint8Array
}

function data(f: Fields): DxfEmbeddedData {
  const size = whole(f.number(90), 0, 0xffffffff)
  const chunks: Uint8Array[] = []
  let length = 0, regular = true
  while (f.is(310)) {
    const b = f.take(310)
    if (!(b instanceof Uint8Array) || b.length > 127) throw new SyntaxError('Invalid DXF embedded chunk')
    const prev = chunks[chunks.length - 1]
    if (!b.length || prev && prev.length !== chunks[0]!.length) regular = false
    chunks.push(b)
    length += b.length
  }
  if (length !== size) throw new SyntaxError('DXF embedded length mismatch')
  const bytes = new Uint8Array(length)
  let at = 0
  for (const b of chunks) { bytes.set(b, at); at += b.length }
  if (!chunks.length) return { bytes }
  const unit = chunks[0]!.length
  return { bytes, chunks: regular && chunks[chunks.length - 1]!.length <= unit ? unit : chunks.map(b => b.length) }
}

function emit(out: DxfGroup[], v: DxfEmbeddedData) {
  const bytes = v.bytes
  if (!(bytes instanceof Uint8Array)) throw new RangeError('Expected DXF embedded bytes')
  out.push(tag(90, whole(bytes.length, 0, 0xffffffff)))
  const chunks = v.chunks ?? 127
  if (typeof chunks === 'number') {
    const unit = whole(chunks, 1, 127)
    for (let at = 0; at < bytes.length; at += unit)out.push(tag(310, new Uint8Array(bytes.subarray(at, at + unit))))
  } else {
    let at = 0
    for (const length of chunks) {
      const stop = at + whole(length, 0, 127)
      if (stop > bytes.length) throw new RangeError('DXF embedded chunk sizes exceed length')
      out.push(tag(310, new Uint8Array(bytes.subarray(at, stop))))
      at = stop
    }
    if (at !== bytes.length) throw new RangeError('DXF embedded chunk sizes differ from length')
  }
}

export function dxfOleFrame(r: DxfRecord): DxfOleFrame {
  if (r.type !== 'OLEFRAME' && r.type !== 'OLE2FRAME') throw new RangeError('Expected DXF OLE frame')
  const f = new Fields(r, r.type === 'OLEFRAME' ? 'AcDbOleFrame' : 'AcDbOle2Frame')
  const version = whole(f.number(70), -32768, 32767)
  const frame = r.type === 'OLEFRAME' ? { type: r.type, version } as const : {
    type: r.type, version, label: f.text(3), upperLeft: f.point(10), lowerRight: f.point(11),
    objectType: whole(f.number(71), 1, 3) as 1 | 2 | 3, paper: f.flag(72), group73: f.is(73) ? f.number(73) : undefined
  } as const
  const payload = data(f), omitEnd = !f.is(1)
  if (!omitEnd) f.marker(1, 'OLE')
  f.end()
  return { ...frame, ...payload, omitEnd, xdata: dxfXData(r) }
}

function coord(p: DxfPoint) {
  if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2] ?? 0)) throw new RangeError('Invalid DXF OLE position')
  return p
}
export function dxfOleFrameFields(v: DxfOleFrame): DxfGroup[] {
  const out = [tag(100, v.type === 'OLEFRAME' ? 'AcDbOleFrame' : 'AcDbOle2Frame'), tag(70, whole(v.version, -32768, 32767))]
  if (v.type === 'OLE2FRAME') {
    out.push(tag(3, v.label), ...point(10, coord(v.upperLeft)), ...point(11, coord(v.lowerRight)), tag(71, whole(v.objectType, 1, 3)), tag(72, v.paper ? 1 : 0))
    if (v.group73 !== undefined) out.push(tag(73, whole(v.group73, -32768, 32767)))
  } else if (v.type !== 'OLEFRAME') throw new RangeError('Invalid DXF OLE frame type')
  emit(out, v)
  if (!v.omitEnd) out.push(tag(1, 'OLE'))
  writeApplications(out, v.xdata)
  return out
}

export function dxfVbaProject(r: DxfRecord): DxfVbaProject {
  if (r.type !== 'VBA_PROJECT') throw new RangeError('Expected DXF VBA_PROJECT')
  const f = new Fields(r, 'AcDbVbaProject')
  const payload = data(f)
  f.end()
  return { type: r.type, ...payload, xdata: dxfXData(r) }
}
export function dxfVbaProjectFields(v: DxfVbaProject): DxfGroup[] {
  const out = [tag(100, 'AcDbVbaProject')]
  emit(out, v)
  writeApplications(out, v.xdata)
  return out
}

function corner(view: DataView, offset: number): DxfPoint {
  return coord([view.getFloat64(offset, true), view.getFloat64(offset + 8, true), view.getFloat64(offset + 16, true)])
}
/** Inspect a recognized geometry header without loading its content. */
export function dxfOleEnvelope(frame: DxfOleFrame): DxfOleEnvelope | undefined {
  const { bytes } = frame
  if (bytes.length < 2) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const marker = view.getUint16(0, true)
  if (marker !== 0x5580 && marker !== 0x5581) return
  if (bytes.length < 128) throw new SyntaxError('Truncated DXF OLE header')
  const sizeDelta = view.getUint32(124, true) - (bytes.length - 128)
  return {
    marker, upperLeft: corner(view, 2), upperRight: corner(view, 26), lowerRight: corner(view, 50), lowerLeft: corner(view, 74),
    properties: bytes.subarray(98, 124), sizeDelta, content: bytes.subarray(128)
  }
}

export function dxfOleEnvelopeBytes(v: DxfOleEnvelope): Uint8Array {
  if (v.marker !== 0x5580 && v.marker !== 0x5581) throw new RangeError('Invalid DXF OLE header marker')
  if (v.properties.length !== 26) throw new RangeError('Invalid DXF OLE header properties')
  const size = whole(v.content.length + (v.sizeDelta ?? 0), 0, 0xffffffff)
  const bytes = new Uint8Array(v.content.length + 128), view = new DataView(bytes.buffer)
  view.setUint16(0, v.marker, true)
  let at = 2
  for (const p of [v.upperLeft, v.upperRight, v.lowerRight, v.lowerLeft]) {
    coord(p)
    view.setFloat64(at, p[0], true)
    view.setFloat64(at + 8, p[1], true)
    view.setFloat64(at + 16, p[2] ?? 0, true)
    at += 24
  }
  bytes.set(v.properties, 98)
  view.setUint32(124, size, true)
  bytes.set(v.content, 128)
  return bytes
}

function moved(p: DxfPoint, delta: DxfPoint): DxfPoint {
  return coord([p[0] + delta[0], p[1] + delta[1], (p[2] ?? 0) + (delta[2] ?? 0)])
}
/** Translate all four corners and both external anchors without changing the size or orientation. */
export function dxfTranslateOleFrame(frame: DxfOleFrame, delta: DxfPoint): DxfOleFrame {
  const h = dxfOleEnvelope(frame)
  if (!h) throw new RangeError('Missing DXF OLE geometry header')
  const bytes = dxfOleEnvelopeBytes({
    ...h, upperLeft: moved(h.upperLeft, delta), upperRight: moved(h.upperRight, delta),
    lowerRight: moved(h.lowerRight, delta), lowerLeft: moved(h.lowerLeft, delta)
  })
  if (frame.type === 'OLEFRAME') return { ...frame, bytes }
  return { ...frame, bytes, upperLeft: moved(frame.upperLeft, delta), lowerRight: moved(frame.lowerRight, delta) }
}

/** Replace the content while retaining the frame geometry and correcting both lengths. */
export function dxfWithOleContent(frame: DxfOleFrame, content: Uint8Array): DxfOleFrame {
  const h = dxfOleEnvelope(frame)
  if (!h) throw new RangeError('Missing DXF OLE geometry header')
  const bytes = dxfOleEnvelopeBytes({ ...h, content, sizeDelta: 0 })
  return { ...frame, bytes, chunks: typeof frame.chunks === 'number' || bytes.length === frame.bytes.length ? frame.chunks : undefined }
}
