import type { DxfPoint } from './entities.js'
import { dxfPrimitiveIssues, type DxfPrimitive } from './primitives.js'
import { dxfOcsTransform, dxfTransformPoint, type DxfTransform } from './coordinates.js'
import { positive } from './fields.js'

export type DxfPoint3 = [number, number, number]
type Conic = Extract<DxfPrimitive, { type: 'ARC' | 'CIRCLE' | 'ELLIPSE' }>
export type DxfFacePrimitive = Extract<DxfPrimitive, { corners: unknown }>
const tau = 2 * Math.PI
const axes = [0, 1, 2] as const

function xyz([x, y, z = 0]: DxfPoint): DxfPoint3 { return [x, y, z] }
function unit([x, y, z = 0]: DxfPoint): DxfPoint3 {
  const l = positive(Math.hypot(x, y, z))
  return [x / l, y / l, z / l]
}
function rotate(t: number) {
  const x = t % tau
  return x < 0 ? x + tau : x
}
function sweep(s: number, t: number) {
  const a = t - s
  return Math.abs(Math.abs(a) - tau) <= 2e-15 || a !== 0 && a % tau === 0 ? tau : rotate(a)
}
function add(p: DxfPoint3, u: DxfPoint3, t: number): DxfPoint3 {
  return [p[0] + u[0] * t, p[1] + u[1] * t, p[2] + u[2] * t]
}
function transform(m: DxfTransform | undefined, p: DxfPoint, v = false): DxfPoint3 {
  return m ? dxfTransformPoint(m, p, v) : xyz(p)
}
function conic(e: Conic, m?: DxfTransform) {
  const n = e.extrusion ?? [0, 0, 1]
  let center: DxfPoint3, u: DxfPoint3, v: DxfPoint3, start: number, end: number
  if (e.type === 'ELLIPSE') {
    for (const issue of dxfPrimitiveIssues(e)) if (issue !== 'reversed-axes') throw new RangeError('Invalid DXF ellipse ' + issue)
    center = xyz(e.center)
    u = xyz(e.majorAxis)
    const [a, b, c] = unit(n), [x, y, z] = u
    v = [(b * z - c * y) * e.ratio, (c * x - a * z) * e.ratio, (a * y - b * x) * e.ratio]
    start = e.startParameter ?? 0
    end = e.endParameter ?? tau
  } else {
    const o = dxfOcsTransform(n), r = positive(e.radius)
    center = dxfTransformPoint(o, e.center)
    u = dxfTransformPoint(o, [r, 0], true)
    v = dxfTransformPoint(o, [0, r], true)
    start = e.type === 'ARC' ? e.startAngle * Math.PI / 180 : 0
    end = e.type === 'ARC' ? e.endAngle * Math.PI / 180 : tau
  }
  if (!Number.isFinite(end - start)) throw new RangeError('Invalid DXF angle')
  return { center: transform(m, center), u: transform(m, u, true), v: transform(m, v, true), start, span: sweep(start, end) }
}
function onCurve(c: ReturnType<typeof conic>, t: number) {
  return add(add(c.center, c.u, Math.cos(t)), c.v, Math.sin(t))
}

/** Swap reversed axes and shift the parameter origin to retain the locus and travel direction. */
export function dxfNormalizeEllipse(e: Extract<DxfPrimitive, { type: 'ELLIPSE' }>): Extract<DxfPrimitive, { type: 'ELLIPSE' }> {
  const { v, start, span } = conic(e)
  if (e.ratio <= 1) return e
  const s = rotate(start - Math.PI / 2)
  return { ...e, majorAxis: v, ratio: 1 / e.ratio, startParameter: s, endParameter: span === tau ? s + tau : rotate(s + span) }
}

/** Fraction of a finite curve or signed distance on a construction line, in world space. */
export function dxfPrimitivePoint(e: DxfPrimitive, t = 0, m?: DxfTransform): DxfPoint3 {
  if (!Number.isFinite(t)) throw new RangeError('Invalid DXF parameter')
  if (e.type === 'XLINE' || e.type === 'RAY') {
    if (e.type === 'RAY' && t < 0) throw new RangeError('Negative DXF ray distance')
    return transform(m, add(xyz(e.origin), unit(e.direction), t))
  }
  if (t < 0 || t > 1) throw new RangeError('DXF fraction outside [0,1]')
  switch (e.type) {
    case 'POINT': return transform(m, e.point)
    case 'LINE': {
      const a = xyz(e.start), b = xyz(e.end)
      return transform(m, add(add([0, 0, 0], a, 1 - t), b, t))
    }
    case 'CIRCLE': case 'ARC': case 'ELLIPSE': {
      const c = conic(e, m)
      return onCurve(c, c.start + c.span * t)
    }
    default: throw new RangeError('Use dxfFaceEdges for faces')
  }
}

export interface DxfFaceEdge { start: DxfPoint3; end: DxfPoint3; visible: boolean }

/** Keep four edge slots, including a repeated vertex in a triangle. */
export function dxfFaceEdges(e: DxfFacePrimitive, m?: DxfTransform): DxfFaceEdge[] {
  const face = e.type === '3DFACE'
  const mask = face ? e.invisibleEdges ?? 0 : 0
  if (!Number.isInteger(mask) || mask < 0 || mask > 15) throw new RangeError('Invalid DXF edge mask')
  const o = !face && e.extrusion ? dxfOcsTransform(e.extrusion) : undefined
  const order = face ? [0, 1, 2, 3] : [0, 1, 3, 2]
  const vertices = order.map(i => transform(m, transform(o, e.corners[i] ?? e.corners[2])))
  return vertices.map((start, i) => ({ start, end: vertices[(i + 1) % 4]!, visible: (mask & (1 << i)) === 0 }))
}

export interface DxfPrimitiveBounds { min: DxfPoint3; max: DxfPoint3 }

/** Axis extrema after affine placement, including signed thickness and infinite directions. */
export function dxfPrimitiveBounds(e: DxfPrimitive, m?: DxfTransform): DxfPrimitiveBounds {
  const min: DxfPoint3 = [Infinity, Infinity, Infinity], max: DxfPoint3 = [-Infinity, -Infinity, -Infinity]
  function include(p: DxfPoint3) {
    for (const i of axes) {
      min[i] = Math.min(min[i], p[i])
      max[i] = Math.max(max[i], p[i])
    }
  }
  switch (e.type) {
    case 'RAY': case 'XLINE': {
      include(transform(m, e.origin))
      const v = transform(m, unit(e.direction), true)
      for (const i of axes) {
        if (v[i] < 0 || e.type === 'XLINE' && v[i] !== 0) min[i] = -Infinity
        if (v[i] > 0 || e.type === 'XLINE' && v[i] !== 0) max[i] = Infinity
      }
      break
    }
    case 'POINT': include(transform(m, e.point)); break
    case 'LINE': include(transform(m, e.start)); include(transform(m, e.end)); break
    case 'SOLID': case 'TRACE': case '3DFACE':
      for (const edge of dxfFaceEdges(e, m)) include(edge.start)
      break
    case 'ARC': case 'CIRCLE': case 'ELLIPSE': {
      const c = conic(e, m)
      include(onCurve(c, c.start))
      include(onCurve(c, c.start + c.span))
      for (const i of axes) {
        const t = Math.atan2(c.v[i], c.u[i])
        for (const angle of [t, t + Math.PI]) if (rotate(angle - c.start) <= c.span) include(onCurve(c, angle))
      }
      break
    }
  }
  if ('thickness' in e && e.thickness !== undefined) {
    const v = transform(m, unit(e.extrusion ?? [0, 0, 1]), true)
    for (const i of axes) {
      const d = v[i] * e.thickness
      min[i] += Math.min(d, 0)
      max[i] += Math.max(d, 0)
    }
  }
  return { min, max }
}
