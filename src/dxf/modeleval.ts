import type { DxfPoint3 } from './primitivegeometry.js'
import { dxfSplinePoint } from './splines.js'
import type { DxfModelCurve, DxfModelGeometry, DxfModelSurface, DxfModelNet, DxfModelTrim } from './modelgeometry.js'
import { dxfTransformPoint, type DxfTransform } from './coordinates.js'

type P = DxfPoint3
const tau = 2 * Math.PI
function finite(v: number) {
  if (!Number.isFinite(v)) throw new RangeError('Nonfinite model parameter')
  return v
}
function add(a: P, d: P, t: number): P { return [a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]] }
function sub(a: P, b: P): P { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function dot(a: P, b: P) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function cross(a: P, b: P): P { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
function unit(v: P): P {
  const n = finite(Math.hypot(...v))
  if (!n) throw new RangeError('Degenerate model direction')
  return [v[0] / n, v[1] / n, v[2] / n]
}
function circular(c: P, x: P, y: P, r: number, t: number): P { return add(add(c, x, r * Math.cos(t)), y, r * Math.sin(t)) }
function ellipse(c: P, major: P, normal: P, ratio: number, t: number): P {
  return add(add(c, major, Math.cos(t)), cross(unit(normal), major), ratio * Math.sin(t))
}
function world(p: P, m?: DxfTransform) { return m ? dxfTransformPoint(m, p) : p }
export function dxfModelCurvePoint(c: DxfModelCurve, t: number, placement?: DxfTransform): DxfPoint3 {
  finite(t)
  return world(c.kind === 'line' ? add(c.origin, c.direction, t) : ellipse(c.center, c.major, c.normal, c.ratio, t), placement)
}

// Nonzero basis functions for a single span. Control rows are stored with U varying fastest.
function basis(degree: number, knots: readonly number[], parameter: number) {
  const n = knots.length - degree - 1
  if (!Number.isInteger(degree) || degree < 1 || n <= degree) throw new RangeError('Invalid model spline degree')
  let lo = degree, hi = n
  const t = inDomain(parameter, knots[degree]!, knots[n]!)
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1
    if (t < knots[mid]!) hi = mid
    else lo = mid
  }
  const b = new Float64Array(degree + 1)
  b[0] = 1
  for (let j = 1; j <= degree; j++) {
    let carry = 0
    for (let i = 0; i < j; i++) {
      const right = knots[lo + i + 1]! - t, left = t - knots[lo + i + 1 - j]!
      const term = b[i]! / (left + right)
      b[i] = carry + right * term
      carry = left * term
    }
    b[j] = carry
  }
  return { start: lo - degree, values: b, stride: n }
}
function inDomain(t: number, a: number, b: number) {
  const eps = Number.EPSILON * 16 * Math.max(1, Math.abs(a), Math.abs(b))
  if (!(t >= a - eps && t <= b + eps && a < b)) throw new RangeError('Parameter outside model spline domain')
  return Math.min(b, Math.max(a, t))
}
function splinePoint(net: DxfModelNet, u: number, v: number): P {
  const x = basis(net.degreeU, net.knotsU, u), y = basis(net.degreeV, net.knotsV, v)
  if (net.points.length !== x.stride * y.stride || net.weights && net.weights.length !== net.points.length) throw new RangeError('Invalid model control net')
  let a = 0, b = 0, c = 0, w = 0
  for (let j = 0; j < y.values.length; j++) {
    const start = (y.start + j) * x.stride + x.start
    for (let i = 0; i < x.values.length; i++) {
      const p = net.points[start + i]!, q = x.values[i]! * y.values[j]! * (net.weights?.[start + i] ?? 1)
      a += p[0] * q
      b += p[1] * q
      c += p[2] * q
      w += q
    }
  }
  if (!w || !Number.isFinite(w)) throw new RangeError('Undefined model spline point')
  return [a / w, b / w, c / w]
}

/** Analytic coordinates use plane distances, cone generator distance and angle,
 * sphere longitude and latitude, or torus ring and tube angles. Splines use native knots. */
export function dxfModelSurfacePoint(s: DxfModelSurface, u: number, v: number, placement?: DxfTransform): DxfPoint3 {
  finite(u)
  finite(v)
  const t = s.reverseV ? -v : v
  let p: P
  switch (s.kind) {
    case 'plane':
      p = add(add(s.origin, s.x, u), cross(unit(s.normal), s.x), t)
      break
    case 'sphere': {
      const pole = unit(s.pole), x = unit(s.x), r = Math.abs(s.radius)
      p = circular(add(s.center, pole, r * Math.sin(t)), x, cross(pole, x), r * Math.cos(t), u)
      break
    }
    case 'torus': {
      const axis = unit(s.axis), x = unit(s.x)
      p = circular(add(s.center, axis, s.minor * Math.sin(t)), x, cross(axis, x), s.major + s.minor * Math.cos(t), u)
      break
    }
    case 'cone': {
      const axis = unit(s.axis), r = Math.hypot(...s.major)
      if (!r) throw new RangeError('Invalid model cone base')
      const local = ellipse([0, 0, 0], s.major, axis, s.ratio, t)
      p = add(add(s.center, axis, s.cosine * u), local, 1 + s.sine * u / r)
      break
    }
    case 'spline':
      p = splinePoint(s.net, u, t)
      break
  }
  return world(p, placement)
}
export function dxfModelTrimPoint(trim: DxfModelTrim, t: number): [number, number] {
  const s = trim.curve
  const p = dxfSplinePoint(s, inDomain(trim.reversed ? -t : t, s.knots[s.degree]!, s.knots[s.controlPoints.length]!))
  return [p[0] + trim.offset[0], p[1] + trim.offset[1]]
}
export interface DxfModelEdge {
  id: number
  start: DxfPoint3
  end: DxfPoint3
  curve?: DxfModelCurve
  first: number
  last: number
}
function parameter(c: DxfModelCurve, p: P) {
  if (c.kind === 'line') {
    const d = dot(c.direction, c.direction)
    if (!d) throw new RangeError('Degenerate model line')
    return dot(sub(p, c.origin), c.direction) / d
  }
  const q = sub(p, c.center)
  return Math.atan2(dot(q, cross(unit(c.normal), c.major)) / c.ratio, dot(q, c.major))
}
export function dxfModelEdges(g: DxfModelGeometry): Map<number, DxfModelEdge> {
  const result = new Map<number, DxfModelEdge>(), points = new Map(g.topology.vertices.map(v => [v.id, v.position]))
  for (const edge of g.topology.edges) {
    const start = points.get(edge.start)!, end = points.get(edge.end)!
    if (edge.curve === -1) {
      if (edge.start !== edge.end) throw new SyntaxError('Missing curve on a non-degenerate model edge')
      result.set(edge.id, { id: edge.id, start, end, first: 0, last: 0 })
      continue
    }
    const c = g.curves.get(edge.curve)
    if (!c) throw new SyntaxError('Missing model curve ' + edge.curve)
    const sign = edge.reversed ? -1 : 1
    const first = edge.startParameter === undefined ? parameter(c, start) : sign * edge.startParameter
    let last = edge.endParameter === undefined ? parameter(c, end) : sign * edge.endParameter
    if (edge.endParameter === undefined && c.kind === 'ellipse' && (last - first) * sign <= 0) last += sign * tau
    result.set(edge.id, { id: edge.id, start, end, curve: c, first, last })
  }
  return result
}
function fraction(s: number) {
  if (!(s >= 0 && s <= 1)) throw new RangeError('Expected a model edge fraction between zero and one')
  return s
}
/** Fraction follows the edge from start to end, independent of the coedge's traversal. */
export function dxfModelEdgePoint(edge: DxfModelEdge, s: number, placement?: DxfTransform): DxfPoint3 {
  fraction(s)
  if (!edge.curve) return world([...edge.start], placement)
  return dxfModelCurvePoint(edge.curve, (1 - s) * edge.first + s * edge.last, placement)
}

function deviation(s: Exclude<DxfModelSurface, { kind: 'spline' }>, p: P) {
  if (s.kind === 'plane') return Math.abs(dot(sub(p, s.origin), unit(s.normal)))
  const q = sub(p, s.center)
  if (s.kind === 'sphere') return Math.abs(Math.hypot(...q) - Math.abs(s.radius))
  const axis = unit(s.axis), h = dot(q, axis), base = add(q, axis, -h)
  if (s.kind === 'torus') {
    const r = Math.hypot(...base), a = Math.abs(s.major), b = Math.abs(s.minor)
    const outer = Math.abs(Math.hypot(r - a, h) - b)
    return a < b ? Math.min(outer, Math.abs(Math.hypot(r + a, h) - b)) : outer
  }
  const x = unit(s.major), y = cross(axis, x), radius = Math.hypot(...s.major)
  const radial = Math.hypot(dot(base, x), dot(base, y) / s.ratio)
  return Math.abs((radial - radius) * s.cosine - h * s.sine)
}

export interface DxfModelCheck {
  ends: number
  samples: number
  trimSamples: number
  maxEndpointError: number
  maxBoundaryError: number
  outsideRange: number[]
  issues: { kind: 'endpoint' | 'boundary' | 'trim'; record: number; fraction: number; error: number }[]
}
/** Sample the boundary of each face in model coordinates. Does not bound unsampled error. */
export function checkDxfModelGeometry(g: DxfModelGeometry, tolerance: number, segments = 8): DxfModelCheck {
  if (!Number.isFinite(tolerance) || tolerance < 0 || !Number.isSafeInteger(segments) || segments < 1) throw new RangeError('Invalid model check parameters')
  const result: DxfModelCheck = { ends: 0, samples: 0, trimSamples: 0, maxEndpointError: 0, maxBoundaryError: 0, outsideRange: [], issues: [] }
  const edges = dxfModelEdges(g)
  function check(kind: 'endpoint' | 'boundary' | 'trim', record: number, fraction: number, error: number) {
    finite(error)
    if (kind === 'endpoint') {
      result.ends++
      result.maxEndpointError = Math.max(result.maxEndpointError, error)
    } else {
      result.samples++
      if (kind === 'trim') result.trimSamples++
      result.maxBoundaryError = Math.max(result.maxBoundaryError, error)
    }
    if (error > tolerance) result.issues.push({ kind, record, fraction, error })
  }
  for (const edge of edges.values()) {
    if (edge.curve) {
      const [lo, hi] = edge.curve.range
      const eps = Number.EPSILON * 32 * Math.max(1, Math.abs(edge.first), Math.abs(edge.last))
      if (lo !== null && Math.min(edge.first, edge.last) < lo - eps || hi !== null && Math.max(edge.first, edge.last) > hi + eps) result.outsideRange.push(edge.id)
    }
    check('endpoint', edge.id, 0, Math.hypot(...sub(edge.start, dxfModelEdgePoint(edge, 0))))
    check('endpoint', edge.id, 1, Math.hypot(...sub(edge.end, dxfModelEdgePoint(edge, 1))))
  }
  const faces = new Map(g.topology.faces.map(f => [f.id, f.surface]))
  const loops = new Map(g.topology.loops.map(l => [l.id, faces.get(l.face)!]))
  const parameters = new Map(g.topology.edges.map(e => [e.id, e]))
  for (const coedge of g.topology.coedges) {
    const id = loops.get(coedge.loop)!, surface = g.surfaces.get(id)
    if (!surface) throw new SyntaxError('Missing model face surface')
    const edge = edges.get(coedge.edge)!, t = parameters.get(edge.id)!
    const trim = g.trims.get(coedge.pcurve)
    if (coedge.pcurve !== -1 && (!trim || trim.surface !== id)) throw new SyntaxError('Mismatched model trim surface')
    if (!trim && surface.kind === 'spline') throw new SyntaxError('Missing model spline trim')
    for (let j = 0; j <= segments; j++) {
      const s = j / segments, q = coedge.reversed ? 1 - s : s
      const p = dxfModelEdgePoint(edge, q)
      if (trim) {
        if (t.startParameter === undefined || t.endParameter === undefined) throw new SyntaxError('Missing model trim parameters')
        const param = (coedge.reversed ? -1 : 1) * ((1 - q) * t.startParameter + q * t.endParameter)
        const [u, v] = dxfModelTrimPoint(trim, param)
        check('trim', coedge.id, s, Math.hypot(...sub(p, dxfModelSurfacePoint(surface, u, v))))
      } else if (surface.kind !== 'spline') check('boundary', coedge.id, s, deviation(surface, p))
    }
  }
  return result
}
