import type { DxfPoint } from './entities.js'
import type { DxfGroup, DxfDocument } from './groups.js'
import { type DxfRecord } from './document.js'
import { Fields, tag, point, whole } from './fields.js'
import { put, coordinates, numberAt } from './annotation-fields.js'
import { objectId } from './namedobjects.js'
import { dxfHandles } from './sections.js'
import { dxfOcsTransform, dxfTransformPoint } from './coordinates.js'
import { dxfPrimitive } from './primitives.js'
import { dxfPrimitivePoint, type DxfPoint3 } from './primitivegeometry.js'
import { dxfLightweightPolyline, dxfBulgePoint } from './polylines.js'
import { dxfDimension, dxfDimensionMeasurement, dxfDimensionScale, type DxfDimension } from './dimensions.js'

export interface DxfSnapTarget {
  path: readonly string[]
  subentity: number
  marker: number
  external?: string
}
export interface DxfSnapPoint {
  slot: 0 | 1 | 2 | 3
  snap: number
  target: DxfSnapTarget
  parameter: number
  point: DxfPoint
  intersection?: DxfSnapTarget
  hasLastPoint: boolean
}
export interface DxfDimensionAssociation {
  dimension: string
  transSpace: boolean
  rotatedType: number
  points: readonly DxfSnapPoint[]
}

function target(f: Fields, other: boolean): DxfSnapTarget {
  const path: string[] = [], code = other ? 332 : 331
  while (f.is(code)) path.push(f.text(code))
  if (!path.length) throw new SyntaxError('Missing DXF snap object path')
  const subentity = f.number(other ? 74 : 73), marker = f.number(other ? 92 : 91), external = other ? 302 : 301
  return { path, subentity, marker, external: f.is(external) ? f.text(external) : undefined }
}

export function dxfDimensionAssociation(record: DxfRecord): DxfDimensionAssociation {
  if (record.type !== 'DIMASSOC') throw new RangeError('Expected DXF DIMASSOC')
  const f = new Fields(record, 'AcDbDimAssoc')
  const dimension = f.text(330), mask = whole(f.number(90), 0, 15), transSpace = f.flag(70), rotatedType = f.number(71)
  const points: DxfSnapPoint[] = []
  for (const slot of [0, 1, 2, 3] as const) {
    if (!(mask & (1 << slot))) continue
    f.marker(1, 'AcDbOsnapPointRef')
    const snap = whole(f.number(72), 0, 13), main = target(f, false), parameter = f.number(40), position = f.point(10)
    const intersection = f.is(332) ? target(f, true) : undefined
    points.push({ slot, snap, target: main, parameter, point: position, intersection, hasLastPoint: f.flag(75) })
  }
  f.end()
  return { dimension, transSpace, rotatedType, points }
}

function emitTarget(out: DxfGroup[], v: DxfSnapTarget, other: boolean) {
  if (!v.path.length) throw new RangeError('Empty DXF snap object path')
  for (const h of v.path) {
    if (objectId(h) === '0') throw new RangeError('Null DXF snap handle')
    out.push(tag(other ? 332 : 331, h))
  }
  out.push(tag(other ? 74 : 73, whole(v.subentity, 0, 32767)), tag(other ? 92 : 91, whole(v.marker, -2147483648, 2147483647)))
  put(out, other ? 302 : 301, v.external)
}
export function dxfDimensionAssociationFields(a: DxfDimensionAssociation): DxfGroup[] {
  if (objectId(a.dimension) === '0') throw new RangeError('Null DXF dimension handle')
  let mask = 0
  for (const p of a.points) {
    const bit = 1 << whole(p.slot, 0, 3)
    if (mask & bit) throw new RangeError('Duplicate DXF dimension point slot')
    mask |= bit
  }
  const out = [tag(100, 'AcDbDimAssoc'), tag(330, a.dimension), tag(90, mask), tag(70, +a.transSpace), tag(71, whole(a.rotatedType, 0, 32767))]
  for (const p of [...a.points].sort((u, v) => u.slot - v.slot)) {
    out.push(tag(1, 'AcDbOsnapPointRef'), tag(72, whole(p.snap, 0, 13)))
    emitTarget(out, p.target, false)
    out.push(tag(40, p.parameter), ...point(10, p.point))
    if (p.intersection) emitTarget(out, p.intersection, true)
    out.push(tag(75, +p.hasLastPoint))
  }
  for (const g of out) if (typeof g.value === 'number' && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF dimension reference')
  return out
}

function interpolate(a: DxfPoint, b: DxfPoint, t: number): DxfPoint3 {
  const z = a[2] ?? 0
  if (t === 1) return [b[0], b[1], b[2] ?? 0]
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z + ((b[2] ?? 0) - z) * t]
}
function segmentFraction(p: DxfSnapPoint) {
  switch (p.snap) {
    case 13: return 0
    case 1: return 1
    case 2: return 0.5
    case 10: return p.parameter
    default: throw new RangeError('Unsupported DXF segment snap ' + p.snap)
  }
}
function vertices(doc: DxfDocument, r: DxfRecord) {
  const list: DxfRecord[] = []
  let start = r.end
  while (doc.groups[start]?.code === 0 && doc.groups[start]!.value === 'VERTEX') {
    let end = start + 1
    while (end < doc.groups.length && doc.groups[end]!.code !== 0) end++
    list.push({ type: 'VERTEX', start, end, groups: doc.groups.slice(start, end) })
    start = end
  }
  if (doc.groups[start]?.value !== 'SEQEND') throw new SyntaxError('Missing DXF polyline terminator')
  return list
}

function lookup(index: ReadonlyMap<string, DxfRecord>, handle: string) {
  const r = index.get(objectId(handle))
  if (!r) throw new SyntaxError('Missing DXF snap target ' + handle)
  return r
}

function segment(doc: DxfDocument, r: DxfRecord, p: DxfSnapPoint, index: ReadonlyMap<string, DxfRecord>): DxfPoint3 {
  const t = segmentFraction(p)
  if (t < 0 || t > 1) throw new RangeError('Invalid DXF segment fraction')
  if (r.type === 'LWPOLYLINE') {
    const l = dxfLightweightPolyline(r), i = p.target.marker - 1
    const v = l.vertices[i], w = i === l.vertices.length - 1 && l.closed ? l.vertices[0] : l.vertices[i + 1]
    if (!v || !w) throw new RangeError('Missing DXF polyline segment')
    const [x, y] = dxfBulgePoint([v.x, v.y], [w.x, w.y], v.bulge ?? 0, t)
    return dxfTransformPoint(dxfOcsTransform(l.extrusion ?? [0, 0, 1]), [x, y, l.elevation ?? 0])
  }
  const list = vertices(doc, r), flags = numberAt(r.groups, 70) ?? 0
  if (flags & (16 | 64)) throw new RangeError('Mesh vertex snap requires face topology')
  const id = p.target.path[1]
  const start = id ? lookup(index, id).start : undefined
  const i = start !== undefined ? list.findIndex(v => v.start === start) : p.target.marker - 1
  const v = list[i], w = i === list.length - 1 && (flags & 1) ? list[0] : list[i + 1]
  if (!v || !w) throw new RangeError('Missing DXF polyline vertex')
  const a = coordinates(v.groups, 10), b = coordinates(w.groups, 10)
  if (flags & 8) return interpolate(a, b, t)
  const [x, y] = dxfBulgePoint(a, b, numberAt(v.groups, 42) ?? 0, t)
  const normal = r.groups.some(g => g.code === 210) ? coordinates(r.groups, 210) : [0, 0, 1] as const
  return dxfTransformPoint(dxfOcsTransform(normal), [x, y, numberAt(r.groups, 30) ?? 0])
}

function difference(a: DxfPoint, b: DxfPoint): DxfPoint3 {
  return [a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0)]
}
function cross(a: DxfPoint3, b: DxfPoint3): DxfPoint3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function dot(a: DxfPoint3, b: DxfPoint3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function intersectionPoint(p: DxfSnapPoint, other: DxfSnapTarget, index: ReadonlyMap<string, DxfRecord>) {
  if (p.snap !== 6 || other.path.length !== 1 || p.target.path.length !== 1 || other.external !== undefined) throw new RangeError('Unsupported DXF intersection reference')
  const first = dxfPrimitive(lookup(index, p.target.path[0]!)), second = dxfPrimitive(lookup(index, other.path[0]!))
  if (first.type !== 'LINE' || second.type !== 'LINE') throw new RangeError('Expected DXF line intersection')
  const u = difference(first.end, first.start), v = difference(second.end, second.start), w = difference(second.start, first.start)
  const n = cross(u, v), denominator = dot(n, n)
  if (!denominator) throw new RangeError('No unique DXF line intersection')
  const t = dot(cross(w, v), n) / denominator, s = dot(cross(w, u), n) / denominator
  if (t < 0 || t > 1 || s < 0 || s > 1) throw new RangeError('DXF intersection outside line segments')
  const a = interpolate(first.start, first.end, t), b = interpolate(second.start, second.end, s)
  if (Math.hypot(...difference(a, b)) > 1e-10 * Math.max(1, Math.hypot(...u), Math.hypot(...v))) throw new RangeError('Skew DXF lines')
  return a
}

function snapPoint(doc: DxfDocument, p: DxfSnapPoint, index: ReadonlyMap<string, DxfRecord>): DxfPoint3 {
  if (p.target.external !== undefined || p.hasLastPoint) throw new RangeError('DXF snap requires external or dependent geometry')
  if (p.intersection) return intersectionPoint(p, p.intersection, index)
  const r = lookup(index, p.target.path[0]!)
  if (p.target.path.length > 1 && (r.type !== 'POLYLINE' || p.target.path.length !== 2)) throw new RangeError('Unsupported nested DXF snap path')
  if (r.type === 'LWPOLYLINE' || r.type === 'POLYLINE') return segment(doc, r, p, index)
  if (r.type === 'INSERT' && p.snap === 7) {
    const n = r.groups.some(g => g.code === 210) ? coordinates(r.groups, 210) : [0, 0, 1] as const
    return dxfTransformPoint(dxfOcsTransform(n), coordinates(r.groups, 10))
  }
  const shape = dxfPrimitive(r)
  if (shape.type === 'RAY' || shape.type === 'XLINE') {
    if (p.snap === 13 && shape.type === 'RAY') return dxfPrimitivePoint(shape, 0)
    if (p.snap === 10) return dxfPrimitivePoint(shape, p.parameter)
  }
  if (shape.type === 'POINT' && p.snap === 4) return dxfPrimitivePoint(shape)
  if (shape.type === 'LINE') return dxfPrimitivePoint(shape, segmentFraction(p))
  if (shape.type === 'CIRCLE' || shape.type === 'ARC' || shape.type === 'ELLIPSE') {
    if (p.snap === 3) {
      if (shape.type === 'ELLIPSE') return [shape.center[0], shape.center[1], shape.center[2] ?? 0]
      return dxfTransformPoint(dxfOcsTransform(shape.extrusion ?? [0, 0, 1]), shape.center)
    }
    if (p.snap === 5 && shape.type === 'CIRCLE') {
      if (Math.abs(p.point[2] ?? 0) >= 1e50) throw new RangeError('DXF quadrant snap needs a stored location')
      let best = dxfPrimitivePoint(shape, 0), distance = Math.hypot(...difference(p.point, best))
      for (let i = 1; i <= 3; i++) {
        const candidate = dxfPrimitivePoint(shape, i / 4), d = Math.hypot(...difference(p.point, candidate))
        if (d < distance) { best = candidate; distance = d }
      }
      return best
    }
    if (p.snap === 10) {
      if (shape.type === 'ELLIPSE') return dxfPrimitivePoint({ ...shape, startParameter: p.parameter, endParameter: p.parameter })
      const angle = p.parameter * 180 / Math.PI
      return dxfPrimitivePoint({ ...shape, type: 'ARC', startAngle: angle, endAngle: angle })
    }
    if (shape.type !== 'CIRCLE') return dxfPrimitivePoint(shape, segmentFraction(p))
  }
  throw new RangeError('Unsupported DXF snap ' + p.snap + ' on ' + r.type)
}

export interface DxfResolvedDimensionPoint {
  slot: number
  position: DxfPoint3
  definition: DxfPoint
  distance: number
}
export interface DxfResolvedDimension {
  dimension: DxfRecord
  points: DxfResolvedDimensionPoint[]
  updated: DxfDimension
  geometricMeasurement: number
  measurement: number
}

/** Return a new definition. A saved point may be a sentinel rather than a coordinate. */
export function dxfResolveDimensionAssociation(doc: DxfDocument, r: DxfRecord, index: ReadonlyMap<string, DxfRecord> = dxfHandles(doc)): DxfResolvedDimension {
  const a = dxfDimensionAssociation(r)
  if (a.transSpace) throw new RangeError('DXF trans-space association requires a viewport transform')
  const dimension = lookup(index, a.dimension)
  const updated = dxfDimension(dimension)
  const points: DxfResolvedDimensionPoint[] = []
  for (const ref of a.points) {
    const position = snapPoint(doc, ref, index), slot = ref.slot
    let definition: DxfPoint | undefined
    switch (updated.kind) {
      case 'aligned': case 'linear': case 'angular': case 'angular3': case 'arc':
        if (slot === 0) { definition = updated.first; updated.first = position }
        else if (slot === 1) { definition = updated.second; updated.second = position }
        else if (slot === 2 && updated.kind === 'angular') { definition = updated.other; updated.other = position }
        else if (slot === 3 && updated.kind === 'angular') { definition = updated.definition; updated.definition = position }
        else if (slot === 2 && (updated.kind === 'arc' || updated.kind === 'angular3')) { definition = updated.center; updated.center = position }
        break
      case 'ordinate':
        if (slot === 1) { definition = updated.feature; updated.feature = position }
        else if (slot === 0) { definition = updated.definition; updated.definition = position }
        break
      case 'radius': case 'diameter': case 'jogged': {
        const target = lookup(index, ref.target.path[0]!)
        if (slot !== 1 || ref.snap !== 3 || !['ARC', 'CIRCLE'].includes(target.type)) break
        const radial = dxfPrimitive(target)
        if (radial.type !== 'ARC' && radial.type !== 'CIRCLE') throw new RangeError('Invalid radial association')
        const diameter = updated.kind === 'diameter'
        definition = diameter ? interpolate(updated.definition, updated.chord, 0.5) : updated.definition
        const [x, y, z] = [updated.chord[0] - definition[0], updated.chord[1] - definition[1], (updated.chord[2] ?? 0) - (definition[2] ?? 0)]
        const length = Math.hypot(x, y, z)
        if (!length || !(radial.radius > 0)) throw new RangeError('Degenerate radial association')
        const k = radial.radius / length
        updated.chord = [position[0] + k * x, position[1] + k * y, position[2] + k * z]
        updated.definition = diameter ? [position[0] - k * x, position[1] - k * y, position[2] - k * z] : position
        break
      }
    }
    if (!definition) throw new RangeError('Unsupported DXF association slot ' + slot + ' for ' + updated.kind)
    const distance = Math.hypot(position[0] - definition[0], position[1] - definition[1], position[2] - (definition[2] ?? 0))
    points.push({ slot, position, definition, distance })
  }
  const geometricMeasurement = dxfDimensionMeasurement(updated)
  const measurement = dxfDimensionMeasurement(updated, dxfDimensionScale(doc, dimension))
  delete updated.storedMeasurement
  return { dimension, points, updated, geometricMeasurement, measurement }
}
