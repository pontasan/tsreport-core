import type { DxfPoint } from './entities.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, dxfSections, type DxfRecord } from './document.js'
import { numberAt, requiredNumber, coordinates, optionalPoint, put, putPoint } from './annotation-fields.js'
import { tag, positive, whole } from './fields.js'
import { replaceGraphics } from './proxygraphics.js'

export type DxfPrimitive = { extrusion?: DxfPoint } & (
  | { type: 'POINT'; point: DxfPoint; thickness?: number; ucsAngle?: number }
  | { type: 'LINE'; start: DxfPoint; end: DxfPoint; thickness?: number }
  | { type: 'RAY' | 'XLINE'; origin: DxfPoint; direction: DxfPoint }
  | { type: 'CIRCLE'; center: DxfPoint; radius: number; thickness?: number }
  | { type: 'ARC'; center: DxfPoint; radius: number; startAngle: number; endAngle: number; thickness?: number }
  | { type: 'ELLIPSE'; center: DxfPoint; majorAxis: DxfPoint; ratio: number; startParameter?: number; endParameter?: number }
  | { type: '3DFACE'; corners: readonly [DxfPoint, DxfPoint, DxfPoint, DxfPoint?]; invisibleEdges?: number }
  | { type: 'SOLID' | 'TRACE'; corners: readonly [DxfPoint, DxfPoint, DxfPoint, DxfPoint?]; thickness?: number }
)
export type DxfPrimitiveIssue = 'coincident-endpoints' | 'invalid-radius' | 'zero-normal' | 'zero-direction' | 'non-unit-direction' | 'zero-axis' | 'axis-out-of-plane' | 'invalid-ratio' | 'reversed-axes' | 'invalid-edge-mask'

const markers: Record<DxfPrimitive['type'], string> = {
  POINT: 'AcDbPoint', LINE: 'AcDbLine', ARC: 'AcDbCircle', CIRCLE: 'AcDbCircle', RAY: 'AcDbRay', XLINE: 'AcDbXline',
  ELLIPSE: 'AcDbEllipse', '3DFACE': 'AcDbFace', SOLID: 'AcDbTrace', TRACE: 'AcDbTrace'
}
const codes: Record<DxfPrimitive['type'], Set<number>> = {
  POINT: new Set([10, 20, 30, 39, 50]),
  LINE: new Set([10, 20, 30, 11, 21, 31, 39]),
  CIRCLE: new Set([10, 20, 30, 39, 40]),
  ARC: new Set([10, 20, 30, 39, 40, 50, 51]),
  ELLIPSE: new Set([10, 20, 30, 11, 21, 31, 40, 41, 42]),
  RAY: new Set([10, 20, 30, 11, 21, 31]),
  XLINE: new Set([10, 20, 30, 11, 21, 31]),
  '3DFACE': new Set([10, 20, 30, 11, 21, 31, 12, 22, 32, 13, 23, 33, 70]),
  SOLID: new Set([10, 20, 30, 11, 21, 31, 12, 22, 32, 13, 23, 33, 39]),
  TRACE: new Set([10, 20, 30, 11, 21, 31, 12, 22, 32, 13, 23, 33, 39])
}

// Older records can interleave common attributes and omit subclass markers.
// Even in marked records, application-defined data can repeat geometry codes.
function body(r: DxfRecord, positions?: number[]) {
  const type = r.type as DxfPrimitive['type']
  if (!Object.prototype.hasOwnProperty.call(markers, type)) throw new RangeError('Expected a basic DXF primitive')
  const wanted = codes[type], seen = new Set<number>(), groups: DxfGroup[] = []
  let depth = 0, marker = false, arc = false
  for (let j = 1; j < r.groups.length; j++) {
    const g = r.groups[j]!, code = g.code
    if (code === 1001) break
    if (code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      if (depth < 0) throw new SyntaxError('Invalid DXF application data')
      continue
    }
    if (depth !== 0 || code === 999) continue
    if (code === 100) {
      if (g.value === 'AcDbEntity' && !marker) continue
      if (g.value === markers[type] && !marker) marker = true
      else if (g.value === 'AcDbArc' && type === 'ARC' && marker && !arc) arc = true
      else throw new SyntaxError('Unexpected DXF primitive subclass ' + String(g.value))
      positions?.push(j)
      continue
    }
    if (!wanted.has(code) && code !== 210 && code !== 220 && code !== 230) continue
    if (seen.has(code)) throw new SyntaxError('Duplicate DXF primitive group ' + code)
    seen.add(code)
    groups.push(g)
    positions?.push(j)
  }
  if (depth) throw new SyntaxError('Unclosed DXF application data')
  return { groups, marker }
}

export function dxfPrimitive(record: DxfRecord): DxfPrimitive {
  const { groups: g } = body(record)
  const type = record.type as DxfPrimitive['type']
  const extrusion = optionalPoint(g, 210), thickness = numberAt(g, 39)
  const p = coordinates(g, 10)
  switch (type) {
    case 'POINT': return { type, point: p, extrusion, thickness, ucsAngle: numberAt(g, 50) }
    case 'LINE': return { type, start: p, end: coordinates(g, 11), extrusion, thickness }
    case 'RAY': case 'XLINE': return { type, origin: p, direction: coordinates(g, 11), extrusion }
    case 'CIRCLE': return { type, center: p, radius: requiredNumber(g, 40), extrusion, thickness }
    case 'ARC': return { type, center: p, radius: requiredNumber(g, 40), startAngle: requiredNumber(g, 50), endAngle: requiredNumber(g, 51), extrusion, thickness }
    case 'ELLIPSE': return {
      type, center: p, majorAxis: coordinates(g, 11), ratio: requiredNumber(g, 40),
      startParameter: numberAt(g, 41), endParameter: numberAt(g, 42), extrusion
    }
    case 'SOLID': case 'TRACE': case '3DFACE': {
      const corners: [DxfPoint, DxfPoint, DxfPoint, DxfPoint?] = [p, coordinates(g, 11), coordinates(g, 12)]
      const last = optionalPoint(g, 13)
      if (last) corners.push(last)
      return type === '3DFACE' ? { type, corners, invisibleEdges: numberAt(g, 70), extrusion } : { type, corners, extrusion, thickness }
    }
  }
}

function length(p: DxfPoint) { return Math.hypot(p[0], p[1], p[2] ?? 0) }

export function dxfPrimitiveIssues(e: DxfPrimitive): DxfPrimitiveIssue[] {
  const result: DxfPrimitiveIssue[] = []
  const n = e.extrusion ?? [0, 0, 1], size = length(n)
  if (!size) result.push('zero-normal')
  switch (e.type) {
    case 'LINE':
      if (e.start[0] === e.end[0] && e.start[1] === e.end[1] && (e.start[2] ?? 0) === (e.end[2] ?? 0)) result.push('coincident-endpoints')
      break
    case 'ARC': case 'CIRCLE':
      if (!(e.radius > 0 && Number.isFinite(e.radius))) result.push('invalid-radius')
      break
    case 'RAY': case 'XLINE': {
      const l = length(e.direction)
      if (!l) result.push('zero-direction')
      else if (Math.abs(l - 1) > 1e-12) result.push('non-unit-direction')
      break
    }
    case '3DFACE':
      if (e.invisibleEdges !== undefined && (!Number.isInteger(e.invisibleEdges) || e.invisibleEdges < 0 || e.invisibleEdges > 15)) result.push('invalid-edge-mask')
      break
    case 'ELLIPSE': {
      const a = e.majorAxis, l = length(a)
      if (!l) result.push('zero-axis')
      else if (Math.abs(a[0] * n[0] + a[1] * n[1] + (a[2] ?? 0) * (n[2] ?? 0)) > 1e-10 * l * size) result.push('axis-out-of-plane')
      if (!(e.ratio > 0 && Number.isFinite(e.ratio))) result.push('invalid-ratio')
      else if (e.ratio > 1) result.push('reversed-axes')
      break
    }
  }
  return result
}

function coordinate(out: DxfGroup[], code: number, p: DxfPoint, full: boolean) {
  putPoint(out, code, p)
  if (full && p[2] === undefined) out.push(tag(code + 20, 0))
}

function encode(e: DxfPrimitive, marked: boolean, create: boolean): DxfGroup[] {
  const out: DxfGroup[] = []
  if (marked) out.push(tag(100, markers[e.type]))
  const n = e.extrusion
  if (create && n) positive(length(n))
  switch (e.type) {
    case 'POINT':
      coordinate(out, 10, e.point, create)
      put(out, 39, e.thickness)
      break
    case 'LINE':
      coordinate(out, 10, e.start, create)
      coordinate(out, 11, e.end, create)
      put(out, 39, e.thickness)
      break
    case 'RAY': case 'XLINE': {
      coordinate(out, 10, e.origin, create)
      const [x, y, z = 0] = e.direction
      const scale = create ? positive(length(e.direction)) : 1
      coordinate(out, 11, create ? [x / scale, y / scale, z / scale] : e.direction, create)
      break
    }
    case 'ARC': case 'CIRCLE':
      put(out, 39, e.thickness)
      coordinate(out, 10, e.center, create)
      out.push(tag(40, create ? positive(e.radius) : e.radius))
      break
    case 'ELLIPSE':
      if (create && dxfPrimitiveIssues(e).length) throw new RangeError('Invalid DXF ellipse geometry')
      coordinate(out, 10, e.center, create)
      coordinate(out, 11, e.majorAxis, create)
      break
    case '3DFACE': case 'SOLID': case 'TRACE':
      for (let i = 0; i < 4; i++) {
        const corner = e.corners[i] ?? (create ? e.corners[2] : undefined)
        if (corner) coordinate(out, 10 + i, corner, create)
      }
      if (e.type === '3DFACE') {
        if (e.invisibleEdges !== undefined) out.push(tag(70, create ? whole(e.invisibleEdges, 0, 15) : e.invisibleEdges))
      } else put(out, 39, e.thickness)
      break
  }
  if (n) coordinate(out, 210, n, create)
  if (e.type === 'ARC') {
    if (marked) out.push(tag(100, 'AcDbArc'))
    out.push(tag(50, e.startAngle), tag(51, e.endAngle))
  } else if (e.type === 'ELLIPSE') {
    out.push(tag(40, e.ratio))
    put(out, 41, e.startParameter ?? (create ? 0 : undefined))
    put(out, 42, e.endParameter ?? (create ? 2 * Math.PI : undefined))
  } else if (e.type === 'POINT') put(out, 50, e.ucsAngle)
  for (const g of out) if (g.code !== 100 && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF primitive group ' + g.code)
  return out
}

/** Encode the stored geometry without changing the supplied coordinates or units. */
export function dxfPrimitiveFields(primitive: DxfPrimitive, version = 'AC1032'): DxfGroup[] {
  return encode(primitive, version >= 'AC1012', false)
}

export function newPrimitiveFields(e: DxfPrimitive, version: string): DxfGroup[] {
  if (version < 'AC1012' && ['RAY', 'XLINE', 'ELLIPSE'].includes(e.type)) throw new RangeError(e.type + ' requires AC1012')
  return encode(e, version >= 'AC1012', true)
}

export interface DxfPrimitiveEdit {
  record: DxfRecord
  primitive: DxfPrimitive
}

/** Apply a batch against one record snapshot. Keep common groups and XDATA. */
export function setDxfPrimitives(doc: DxfDocument, edits: readonly DxfPrimitiveEdit[]): void {
  if (!edits.length) return
  const version = dxfVersion(doc)
  const out: DxfGroup[] = []
  let at = 0
  for (const { record: r, primitive } of [...edits].sort((a, b) => a.record.start - b.record.start)) {
    if (r.type !== primitive.type || r.groups[0]?.code !== 0 || String(r.groups[0]?.value).trim().toUpperCase() !== r.type || doc.groups[r.end]?.code !== 0 || r.start < at || r.end - r.start !== r.groups.length || r.groups.some((g, i) => doc.groups[r.start + i] !== g)) throw new RangeError('Mismatched or stale DXF primitive')
    const positions: number[] = []
    const { marker } = body(r, positions)
    if (!positions.length) throw new SyntaxError('Missing DXF primitive fields')
    const original = encode(dxfPrimitive(r), false, false)
    const updated = encode(primitive, false, false)
    if (original.length === updated.length && original.every((g, i) => g.code === updated[i]!.code && g.value === updated[i]!.value)) {
      while (at < r.end) out.push(doc.groups[at++]!)
      continue
    }
    const fields = encode(primitive, marker, true)
    if (version && version < 'AC1012' && !marker && ['RAY', 'XLINE', 'ELLIPSE'].includes(primitive.type)) throw new RangeError('Unsupported legacy DXF primitive')
    const groups: DxfGroup[] = []
    let k = 0
    for (let i = 0; i < r.groups.length; i++) {
      if (i !== positions[k]) groups.push(r.groups[i]!)
      else {
        if (!k) for (const g of fields) groups.push(g)
        k++
      }
    }
    while (at < r.start) out.push(doc.groups[at++]!)
    const clean = groups.some(g => g.code === 310) && groups.some(g => g.code === 100 && g.value === 'AcDbEntity') ? replaceGraphics({ ...r, groups }, null) : groups
    for (const g of clean) out.push(g)
    at = r.end
  }
  while (at < doc.groups.length) out.push(doc.groups[at++]!)
  dxfSections({ ...doc, groups: out })
  doc.groups = out
}
